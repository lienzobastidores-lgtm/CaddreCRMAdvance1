
import { db } from './db';
import { Notification, Quote, Client } from '../types';
import { auth } from './auth';

// Simulador de envío de Email (Logs en consola)
const simulateEmailSending = (to: string, subject: string, body: string) => {
    console.log(`📧 [EMAIL SIMULADO] Para: ${to} | Asunto: ${subject}`);
};

export const notificationService = {
    // 1. Notificar Mención (@Usuario, @Gerencia, @Admin)
    notifyMention: (fromUser: string, text: string, client: Client, link: string) => {
        try {
            const team = db.getTeamMembers();
            const lowerText = text.toLowerCase();
            const recipients = new Set<string>(); // Set evita duplicados

            // A. Detectar destinatarios por ROL
            if (lowerText.includes('@gerencia') || lowerText.includes('@dueño') || lowerText.includes('@dueno')) {
                // 1. Agregar desde el Equipo
                team.filter(m => m.role === 'Gerencia' || m.role === 'Dueño').forEach(m => recipients.add(m.email));
                
                // 2. Agregar Usuario Principal si es Dueño/Gerencia (Fallback importante)
                const mainUserStr = localStorage.getItem('lienzo_user');
                if (mainUserStr) {
                    const mainUser = JSON.parse(mainUserStr);
                    if (mainUser.role === 'Gerencia' || mainUser.role === 'Dueño') {
                        recipients.add(mainUser.email);
                    }
                }
            }

            if (lowerText.includes('@admin') || lowerText.includes('@administracion')) {
                team.filter(m => m.role === 'Administrativo').forEach(m => recipients.add(m.email));
            }

            if (lowerText.includes('@logistica') || lowerText.includes('@taller')) {
                team.filter(m => m.role === 'Logística' || m.role === 'Depósito').forEach(m => recipients.add(m.email));
            }

            // B. Detectar destinatarios por NOMBRE o EMAIL DIRECTO
            team.forEach(member => {
                const mName = member.fullName.toLowerCase();
                const mEmail = member.email.toLowerCase();
                if (lowerText.includes(`@${mName.split(' ')[0]}`) || lowerText.includes(`@${mEmail}`)) {
                    recipients.add(member.email);
                }
            });

            // D. Enviar notificaciones
            recipients.forEach(email => {
                if(!email) return; 
                
                // 1. Alerta Interna
                const note: Notification = {
                    id: Date.now().toString() + Math.random().toString().slice(2,5),
                    toUserEmail: email,
                    fromUser: fromUser,
                    message: `Te mencionó en ${client.nombre} ${client.apellido}: "${text}"`,
                    date: new Date().toISOString(),
                    read: false,
                    type: 'mention',
                    link: link
                };
                db.addNotification(note);

                // 2. Email Externo
                simulateEmailSending(email, `Mención de ${fromUser}`, text);
            });

        } catch (error) {
            console.error("Error enviando notificación de mención:", error);
        }
    },

    // 2. Notificar Venta (Cotización Aceptada)
    notifySale: (quote: Quote, sellerName: string) => {
        try {
            const team = db.getTeamMembers();
            const client = db.getClientById(quote.clientId);
            const clientName = client ? `${client.nombre} ${client.apellido}` : 'Consumidor Final';
            const recipients = new Set<string>();

            // ROLES QUE SIEMPRE RECIBEN ALERTA DE VENTA:
            const alertRoles = ['Dueño', 'Gerencia', 'Administrativo', 'Logística', 'Depósito'];
            
            // 1. Agregar destinatarios del equipo
            team.filter(m => alertRoles.includes(m.role)).forEach(m => recipients.add(m.email));

            // 2. FALLBACK CRÍTICO: Asegurar que el Usuario Principal (Admin/Dueño) reciba la alerta
            // Esto soluciona el problema de que el dueño no reciba alertas si no está en la lista de Equipo
            const mainUserStr = localStorage.getItem('lienzo_user');
            if (mainUserStr) {
                const mainUser = JSON.parse(mainUserStr);
                // Si el usuario principal tiene un rol de jerarquía o no tiene rol definido (asumimos admin), agregarlo
                if (!mainUser.role || ['Gerencia', 'Dueño', 'Administrativo'].includes(mainUser.role)) {
                    recipients.add(mainUser.email);
                }
            }

            // 3. Generar Notificaciones
            recipients.forEach(email => {
                if(!email) return;

                // Alerta Interna
                const note: Notification = {
                    id: Date.now().toString() + Math.random().toString().slice(2,5),
                    toUserEmail: email,
                    fromUser: 'Sistema',
                    message: `🚨 VENTA CONFIRMADA: #${quote.id} - ${clientName} ($${quote.total.toLocaleString()}) por ${sellerName}`,
                    date: new Date().toISOString(),
                    read: false,
                    type: 'system',
                    link: '/quotes'
                };
                db.addNotification(note);

                // Email Simulado
                simulateEmailSending(email, `VENTA CONFIRMADA #${quote.id}`, `Monto: $${quote.total}`);
            });
            
            console.log(`[NOTIFICATIONS] Alerta de venta enviada a ${recipients.size} usuarios.`);

        } catch (error) {
            console.error("Error enviando alerta de venta:", error);
        }
    }
};
