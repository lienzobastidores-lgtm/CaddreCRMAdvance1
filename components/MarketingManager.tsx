
import React, { useState, useMemo, useEffect } from 'react';
import { db } from '../services/db';
import { auth } from '../services/auth';
import { Client, QuoteStatus, JourneyStep, ClientNote } from '../types';
import { Zap, RefreshCw, Send, Check, Rocket, Settings, Plus, Trash2, Save, X, Search, ChevronLeft, ChevronRight, Edit2, CheckSquare, Square, MailCheck, History, Mail, Copy, BookOpen, ExternalLink, Calendar } from 'lucide-react';

// ... (Predefined templates remain the same, ommitted for brevity as they are unchanged) ...
// --- TEMPLATES PARA RECUPERACIÓN (PREDEFINIDOS ACTUALIZADOS) ---
const PREDEFINED_TEMPLATES = [
    {
        id: 'promo_desc',
        name: 'Promo Descuento Flash',
        subject: '🎁 ¡Sorpresa! Un descuento especial para tu obra',
        body: `Hola [Nombre],\n\nQueríamos contarte que esta semana en CADDRE tenemos una **promoción especial** en bastidores de Línea Profesional. \n\nSabemos que la calidad es clave para tu obra, por eso te ofrecemos un **10% OFF** si confirmas tu pedido antes del viernes.\n\n¿Te gustaría ver la lista de precios actualizada?\n\nSaludos,\nEl equipo de CADDRE`
    },
    {
        id: 'quienes_somos',
        name: 'Quiénes Somos',
        subject: 'Te presentamos CADDRE Bastidores',
        body: `Hola [Nombre],\n\nQueríamos invitarte a conocer más sobre nosotros. Somos una fábrica especializada en bastidores profesionales para artistas exigentes.\n\nTrabajamos con lienzos de alta densidad y estructuras reforzadas para garantizar que tu obra perdure en el tiempo.\n\nEstamos en Villa Carlos Paz y hacemos envíos a todo el país. ¡Esperamos ser parte de tu próximo proyecto!\n\nCADDRE`
    },
    {
        id: 'nuestro_equipo',
        name: 'Nuestro Equipo',
        subject: 'Conoce a quienes fabrican tus bastidores',
        body: `Hola [Nombre],\n\nDetrás de cada bastidor hay un equipo de artesanos comprometidos con la calidad. Desde el corte de la madera hasta el tensado final, cuidamos cada detalle.\n\nQueremos que sientas la confianza de trabajar con profesionales que entienden las necesidades del artista.\n\nSaludos del equipo CADDRE.`
    },
    {
        id: 'calidad',
        name: 'Calidad Profesional',
        subject: '¿Por qué elegir Línea Profesional?',
        body: `Hola [Nombre],\n\nLa diferencia está en los detalles. Nuestra Línea Profesional utiliza lienzo de 480gr con 4 capas de imprimación, ideal para soportar carga matérica y técnicas mixtas sin deformarse.\n\nSi buscas durabilidad y tensión perfecta, esta es tu mejor opción.\n\nConsultanos por medidas especiales.`
    },
    {
        id: 'levanta_muertos',
        name: 'Recuperación Cliente',
        subject: '👋 ¿Sigues pintando? Tenemos novedades',
        body: `Hola [Nombre], hace tiempo no hablamos.\n\nEstuvimos renovando nuestro stock y mejorando los tiempos de entrega. Nos encantaría acompañarte en tus próximos proyectos artísticos.\n\nSi estás necesitando bastidores a medida o estándar, avísame y te paso un presupuesto sin compromiso.\n\n¡Espero que estés muy bien!\nCADDRE Bastidores`
    },
    {
        id: 'cotiz_pendiente',
        name: 'Seguimiento Cotización',
        subject: '🎨 Sobre tu presupuesto pendiente',
        body: `Hola [Nombre],\n\nTe escribo para consultarte si pudiste revisar el presupuesto que te enviamos hace unos días.\n\nRecuerda que tenemos una demora de producción de aprox. 15 días, por lo que sería ideal confirmar cuanto antes para reservar tu lugar en la cola de taller.\n\nCualquier duda con las medidas o el precio, estoy a disposición.\n\nSaludos!`
    },
    {
        id: 'agradecimiento',
        name: 'Agradecimiento',
        subject: 'Gracias por confiar en CADDRE',
        body: `Hola [Nombre],\n\nSolo queríamos agradecerte por elegirnos. Es un honor ver nuestras telas convertidas en arte por tus manos.\n\nSi necesitas algo más o tienes alguna sugerencia para mejorar, somos todo oídos.\n\n¡Que tengas un excelente día de creación!`
    }
];

// DEFAULT JOURNEY STEPS
const DEFAULT_JOURNEY_STEPS: JourneyStep[] = [
    {
        id: 'step_1',
        stage: 1,
        dayOffset: 1,
        title: "1. Bienvenida y Confianza",
        subject: "Bienvenido al mundo CADDRE: Calidad para tu arte",
        body: `Hola [Nombre],\n\nGracias por acercarte a CADDRE. Queríamos aprovechar para presentarnos formalmente.\n\nSomos una fábrica especializada en bastidores profesionales. Entendemos que el soporte es el alma de la obra, por eso no usamos telas genéricas.\n\nNuestra Línea Profesional utiliza lienzo de 480gr con 4 capas de imprimación, y nuestros bastidores están diseñados para no deformarse con el tiempo.\n\nCualquier duda técnica que tengas, estoy para asesorarte.\n\nSaludos,\nEl equipo de CADDRE`,
        attachmentNote: ''
    },
    {
        id: 'step_2',
        stage: 2,
        dayOffset: 3,
        title: "2. Calidad y Taller",
        subject: "🎨 ¿Cómo se fabrica tu bastidor?",
        body: `Hola [Nombre],\n\n¿Sabías que cada bastidor CADDRE pasa por un control de escuadrado manual?\n\nEn nuestro taller, nos obsesiona la tensión. Usamos un sistema de ensamblado y tensado que garantiza que la tela responda perfecto a la carga matérica, ya sea óleo, acrílico o técnicas mixtas.\n\nSi buscas una medida especial o una forma compleja (como nuestros circulares 'Orbe' o los profundos 'Box'), podemos hacerlo.\n\n¡Estamos para potenciar tu arte!`,
        attachmentNote: 'Adjuntar foto de taller o detalle de esquina'
    }
];

const ITEMS_PER_PAGE = 10;

const MarketingManager: React.FC = () => {
    const userRole = auth.getCurrentRole();
    const [activeTab, setActiveTab] = useState<'recovery' | 'journey'>(
        userRole === 'Vendedor' ? 'recovery' : 'journey'
    );
    
    const [viewMode, setViewMode] = useState<'campaigns' | 'history'>('campaigns');

    // Recovery State
    const [filterType, setFilterType] = useState<'inactive' | 'pending' | 'new' | 'all'>('inactive');
    const [filterDateStart, setFilterDateStart] = useState('');
    const [filterDateEnd, setFilterDateEnd] = useState('');

    const [recoveryTemplates, setRecoveryTemplates] = useState(() => {
        try {
            const saved = localStorage.getItem('lienzo_recovery_templates');
            return saved ? JSON.parse(saved) : PREDEFINED_TEMPLATES;
        } catch (e) { return PREDEFINED_TEMPLATES; }
    });
    const [selectedTemplateId, setSelectedTemplateId] = useState<string>(PREDEFINED_TEMPLATES[0].id);
    const [isEditingTemplate, setIsEditingTemplate] = useState(false);
    const [copiedId, setCopiedId] = useState<number | null>(null);

    const [selectedClientIds, setSelectedClientIds] = useState<number[]>([]);

    const [refresh, setRefresh] = useState(0);
    const [isEditingConfig, setIsEditingConfig] = useState(false);
    const [journeySteps, setJourneySteps] = useState<JourneyStep[]>([]);

    const [searchTerm, setSearchTerm] = useState('');
    const [page, setPage] = useState(1);

    // NEW: Preview Modal State
    const [previewEmail, setPreviewEmail] = useState<{
        isOpen: boolean;
        client: Client | null;
        subject: string;
        body: string;
        step?: JourneyStep; // If journey
        isBulk?: boolean; // If bulk send
    }>({ isOpen: false, client: null, subject: '', body: '' });

    useEffect(() => {
        const saved = db.getMarketingConfig();
        if (saved && saved.length > 0) {
            setJourneySteps(saved);
        } else {
            setJourneySteps(DEFAULT_JOURNEY_STEPS);
        }
    }, [refresh]);

    useEffect(() => {
        setPage(1);
        setSelectedClientIds([]);
    }, [activeTab, filterType, searchTerm]);

    const clients = db.getClients();
    const quotes = db.getQuotes();

    const handleUpdateRecoveryTemplate = (field: 'subject' | 'body', value: string) => {
        setRecoveryTemplates((prev: any[]) => prev.map((t: any) => t.id === selectedTemplateId ? { ...t, [field]: value } : t));
    };

    const handleSaveRecoveryTemplates = () => {
        localStorage.setItem('lienzo_recovery_templates', JSON.stringify(recoveryTemplates));
        setIsEditingTemplate(false);
        alert("Estrategia guardada correctamente.");
    };

    const handleResetRecoveryTemplates = () => {
        if(confirm("¿Restaurar las plantillas originales? Se perderán tus cambios.")) {
            setRecoveryTemplates(PREDEFINED_TEMPLATES);
            localStorage.setItem('lienzo_recovery_templates', JSON.stringify(PREDEFINED_TEMPLATES));
            setIsEditingTemplate(false);
        }
    };

    const recoveryClientsFiltered = useMemo(() => {
        const today = new Date();
        const ninetyDaysAgo = new Date();
        ninetyDaysAgo.setDate(today.getDate() - 90);
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(today.getDate() - 7);
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(today.getDate() - 30);

        const lowerSearch = searchTerm.toLowerCase();

        return clients.filter(client => {
            // STRICT EMAIL CHECK: Must have '@'
            const email = client.email || '';
            if (!email.includes('@') || email.length < 5) return false;

            if (client.lastPromoSentDate) {
                const lastPromo = new Date(client.lastPromoSentDate);
                if (lastPromo > sevenDaysAgo) return false;
            }

            if (searchTerm) {
                const matches = client.nombre.toLowerCase().includes(lowerSearch) || 
                                client.apellido.toLowerCase().includes(lowerSearch) || 
                                email.toLowerCase().includes(lowerSearch);
                if (!matches) return false;
            }

            // DATE FILTERS
            if (filterDateStart || filterDateEnd) {
                const cDate = new Date(client.createdAt);
                if (filterDateStart && cDate < new Date(filterDateStart)) return false;
                if (filterDateEnd && cDate > new Date(filterDateEnd)) return false;
            }

            const clientQuotes = quotes.filter(q => q.clientId === client.id);
            
            if (filterType === 'inactive') {
                if (clientQuotes.length === 0) return true; 
                const lastQuote = clientQuotes.sort((a,b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())[0];
                const lastDate = new Date(lastQuote.fecha);
                return lastDate < ninetyDaysAgo;
            }

            if (filterType === 'pending') {
                const pending = clientQuotes.find(q => q.estado === QuoteStatus.PENDING || q.estado === QuoteStatus.SENT);
                if (pending) {
                    const date = new Date(pending.fecha);
                    const diffTime = Math.abs(today.getTime() - date.getTime());
                    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
                    return diffDays >= 2;
                }
                return false;
            }

            if (filterType === 'new') {
                if (!client.createdAt) return false;
                const created = new Date(client.createdAt);
                return created > thirtyDaysAgo;
            }

            return true; 
        });
    }, [clients, quotes, filterType, activeTab, searchTerm, refresh, filterDateStart, filterDateEnd]); 

    const journeyClientsFiltered = useMemo(() => {
        const today = new Date();
        const list: { client: Client, nextStep: JourneyStep }[] = [];
        const lowerSearch = searchTerm.toLowerCase();

        const sortedSteps = [...journeySteps].sort((a,b) => a.stage - b.stage);
        if (sortedSteps.length === 0) return [];

        const maxStage = sortedSteps[sortedSteps.length - 1].stage;

        clients.forEach(c => {
            const email = c.email || '';
            if (!email.includes('@')) return;

            if (searchTerm) {
                const matches = c.nombre.toLowerCase().includes(lowerSearch) || 
                                c.apellido.toLowerCase().includes(lowerSearch) || 
                                email.toLowerCase().includes(lowerSearch);
                if (!matches) return;
            }

            const currentStage = c.journeyStage || 0;
            if (currentStage >= maxStage) return;

            const startDate = c.createdAt ? new Date(c.createdAt) : new Date();
            const daysSinceStart = Math.ceil((today.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));

            const lastEmailDate = c.lastJourneyEmailDate ? new Date(c.lastJourneyEmailDate) : null;
            const daysSinceLastEmail = lastEmailDate ? Math.ceil((today.getTime() - lastEmailDate.getTime()) / (1000 * 60 * 60 * 24)) : 999;

            const nextStepConfig = sortedSteps.find(s => s.stage === currentStage + 1);
            
            if (nextStepConfig) {
                const isTime = daysSinceStart >= nextStepConfig.dayOffset;
                const notSentToday = daysSinceLastEmail >= 1; 

                if (isTime && notSentToday) {
                    list.push({ client: c, nextStep: nextStepConfig });
                }
            }
        });

        return list.sort((a,b) => a.nextStep.stage - b.nextStep.stage); 
    }, [clients, refresh, activeTab, journeySteps, searchTerm]);

    const historyLogs = useMemo(() => {
        const logs: { date: string, clientName: string, email: string, subject: string, status: string }[] = [];
        clients.forEach(c => {
            if(c.notas) {
                c.notas.forEach(n => {
                    if (n.text.includes('📧') || n.text.includes('MAIL ENVIADO') || n.text.includes('RECUPERACIÓN ENVIADA') || n.text.includes('CAMPAÑA')) {
                        let subject = "Campaña General";
                        if (n.text.includes(':')) {
                            subject = n.text.split(':')[1].trim();
                        }
                        logs.push({
                            date: n.date,
                            clientName: `${c.nombre} ${c.apellido}`,
                            email: c.email || 'N/A',
                            subject: subject,
                            status: 'Enviado (Generado)'
                        });
                    }
                });
            }
        });
        return logs.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [clients, refresh]);

    const currentList = activeTab === 'journey' ? journeyClientsFiltered : recoveryClientsFiltered;
    const totalPages = Math.ceil(currentList.length / ITEMS_PER_PAGE);
    const paginatedList = currentList.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

    const currentTemplate = recoveryTemplates.find((t: any) => t.id === selectedTemplateId) || recoveryTemplates[0];

    const generateMailToLink = (email: string, subject: string, body: string) => {
        return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    };

    const handleCopy = (text: string, id: number) => {
        navigator.clipboard.writeText(text);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    };

    // --- NEW: PREVIEW & SEND HANDLERS ---

    const handleSendJourneyEmail = (client: Client, step: JourneyStep) => {
        const body = step.body.replace('[Nombre]', client.nombre).replace('[Nombre Cliente]', client.nombre);
        setPreviewEmail({
            isOpen: true,
            client: client,
            subject: step.subject,
            body: body,
            step: step
        });
    };

    const handleSendRecoveryEmail = (client: Client) => {
        const body = currentTemplate.body.replace('[Nombre]', client.nombre).replace('[Nombre Cliente]', client.nombre);
        setPreviewEmail({
            isOpen: true,
            client: client,
            subject: currentTemplate.subject,
            body: body
        });
    };

    const confirmSendEmail = () => {
        const { client, subject, body, step } = previewEmail;
        if (!client) return;

        // Force window location to mailto
        window.location.href = generateMailToLink(client.email, subject, body);

        const currentUser = auth.getUser();
        const userName = currentUser?.username || 'Sistema';
        
        let newNote: ClientNote;

        if (step) {
            newNote = {
                id: Date.now().toString(),
                date: new Date().toISOString(),
                text: `📧 MAIL ENVIADO: ${subject} (Etapa: ${step.title})`,
                author: `${userName} (Marketing)`
            };
            const updatedClient = { 
                ...client, 
                journeyStage: step.stage, 
                lastJourneyEmailDate: new Date().toISOString(),
                notas: [...(client.notas || []), newNote] 
            };
            db.updateClient(updatedClient);
        } else {
            newNote = {
                id: Date.now().toString(),
                date: new Date().toISOString(),
                text: `📧 RECUPERACIÓN ENVIADA: ${subject}`,
                author: `${userName} (Marketing)`
            };
            const updatedClient = { 
                ...client,
                lastPromoSentDate: new Date().toISOString(),
                notas: [...(client.notas || []), newNote] 
            };
            db.updateClient(updatedClient);
        }

        setPreviewEmail({ isOpen: false, client: null, subject: '', body: '' });
        setRefresh(prev => prev + 1);
    };

    const toggleSelectAll = () => {
        if (selectedClientIds.length === currentList.length) {
            setSelectedClientIds([]);
        } else {
            const ids = activeTab === 'journey' 
                ? (currentList as any[]).map(i => i.client.id)
                : (currentList as Client[]).map(c => c.id);
            setSelectedClientIds(ids);
        }
    };

    const toggleSelectClient = (id: number) => {
        setSelectedClientIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
    };

    const handleBulkSend = () => {
        if (selectedClientIds.length === 0) return;
        
        const targets = clients.filter(c => selectedClientIds.includes(c.id));
        if (targets.length === 0) return;

        const emails = targets.map(c => c.email).filter(e => e && e.includes('@')).join(',');
        const genericBody = currentTemplate.body.replace(/Hola \[Nombre\],/g, 'Hola,').replace(/Hola \[Nombre Cliente\],/g, 'Hola,');
        
        // Use preview/confirmation even for bulk? Or mostly standard. 
        // For bulk, let's just trigger. But maybe better to show what's happening.
        if (confirm(`¿Enviar campaña a ${targets.length} clientes? Se abrirá tu correo con copia oculta.`)) {
             window.location.href = `mailto:?bcc=${emails}&subject=${encodeURIComponent(currentTemplate.subject)}&body=${encodeURIComponent(genericBody)}`;

            const currentUser = auth.getUser();
            const userName = currentUser?.username || 'Sistema';
            const now = new Date().toISOString();

            targets.forEach(client => {
                const newNote: ClientNote = {
                    id: Date.now().toString() + Math.random(),
                    date: now,
                    text: `📧 CAMPAÑA MASIVA ENVIADA: ${currentTemplate.name}`,
                    author: `${userName} (Marketing)`
                };
                const updatedClient = { 
                    ...client,
                    lastPromoSentDate: now,
                    notas: [...(client.notas || []), newNote] 
                };
                db.updateClient(updatedClient);
            });

            setSelectedClientIds([]);
            setRefresh(prev => prev + 1);
        }
    };

    const handleUpdateStep = (id: string, field: keyof JourneyStep, value: string | number) => {
        setJourneySteps(prev => prev.map(s => s.id === id ? { ...s, [field]: value } : s));
    };

    const handleAddStep = () => {
        const nextStage = journeySteps.length > 0 ? Math.max(...journeySteps.map(s => s.stage)) + 1 : 1;
        const newStep: JourneyStep = {
            id: Date.now().toString(),
            stage: nextStage,
            dayOffset: (nextStage * 2) + 1,
            title: `${nextStage}. Nuevo Paso`,
            subject: 'Asunto...',
            body: 'Hola [Nombre]...',
            attachmentNote: ''
        };
        setJourneySteps([...journeySteps, newStep]);
    };

    const handleDeleteStep = (id: string) => {
        if(confirm("¿Eliminar este paso de la secuencia?")) {
            setJourneySteps(prev => prev.filter(s => s.id !== id));
        }
    };

    const handleSaveConfig = () => {
        db.saveMarketingConfig(journeySteps);
        setIsEditingConfig(false);
        setRefresh(prev => prev + 1);
    };

    return (
        <div className="flex flex-col h-[calc(100vh-140px)] animate-fadeIn relative">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <div>
                    <h2 className="text-3xl font-black text-slate-900 tracking-tight uppercase flex items-center gap-2">
                        <Zap size={28} className="text-yellow-500"/> Marketing & Fidelización
                    </h2>
                    <p className="text-gray-500 text-sm mt-1">Automatización asistida para generar confianza y reactivar clientes.</p>
                </div>
                
                <div className="flex bg-gray-100 p-1 rounded-xl">
                    <button 
                        onClick={() => setViewMode('campaigns')}
                        className={`px-4 py-2 rounded-lg text-sm font-bold uppercase transition-all flex items-center gap-2 ${viewMode === 'campaigns' ? 'bg-slate-900 text-white shadow' : 'text-gray-500 hover:bg-gray-200'}`}
                    >
                        <Mail size={16}/> Campañas Activas
                    </button>
                    <button 
                        onClick={() => setViewMode('history')}
                        className={`px-4 py-2 rounded-lg text-sm font-bold uppercase transition-all flex items-center gap-2 ${viewMode === 'history' ? 'bg-slate-900 text-white shadow' : 'text-gray-500 hover:bg-gray-200'}`}
                    >
                        <History size={16}/> Historial de Envíos
                    </button>
                </div>
            </div>

            {viewMode === 'history' ? (
                <div className="flex-1 bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col animate-fadeIn">
                    <div className="p-4 bg-gray-50 border-b border-gray-200">
                        <h3 className="font-bold text-slate-900 uppercase text-sm">Registro de Correos Generados</h3>
                        <p className="text-xs text-gray-500">Muestra los intentos de envío registrados al abrir el cliente de correo.</p>
                    </div>
                    <div className="flex-1 overflow-auto custom-scrollbar p-6">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-white text-gray-500 font-bold uppercase text-xs border-b border-gray-200 sticky top-0">
                                <tr>
                                    <th className="p-3">Fecha</th>
                                    <th className="p-3">Cliente</th>
                                    <th className="p-3">Email Destino</th>
                                    <th className="p-3">Asunto / Campaña</th>
                                    <th className="p-3 text-right">Estado</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {historyLogs.map((log, idx) => (
                                    <tr key={idx} className="hover:bg-gray-50 transition-colors">
                                        <td className="p-3 text-gray-500">{new Date(log.date).toLocaleString()}</td>
                                        <td className="p-3 font-bold text-slate-900">{log.clientName}</td>
                                        <td className="p-3 text-gray-600">{log.email}</td>
                                        <td className="p-3 font-medium text-blue-700">{log.subject}</td>
                                        <td className="p-3 text-right">
                                            <span className="bg-green-100 text-green-700 px-2 py-1 rounded text-[10px] font-bold uppercase">Enviado</span>
                                        </td>
                                    </tr>
                                ))}
                                {historyLogs.length === 0 && (
                                    <tr><td colSpan={5} className="p-10 text-center text-gray-400">No hay historial de envíos.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
                <div className="flex flex-col h-full gap-4">
                    <div className="flex gap-2">
                        {userRole !== 'Vendedor' && (
                            <button 
                                onClick={() => setActiveTab('journey')}
                                className={`px-4 py-2 rounded-t-lg text-sm font-bold uppercase transition-all flex items-center gap-2 border-b-2 ${activeTab === 'journey' ? 'border-slate-900 text-slate-900 bg-white' : 'border-transparent text-gray-400 hover:text-gray-600'}`}
                            >
                                <Rocket size={16}/> Viaje de Confianza
                            </button>
                        )}
                        <button 
                            onClick={() => setActiveTab('recovery')}
                            className={`px-4 py-2 rounded-t-lg text-sm font-bold uppercase transition-all flex items-center gap-2 border-b-2 ${activeTab === 'recovery' ? 'border-slate-900 text-slate-900 bg-white' : 'border-transparent text-gray-400 hover:text-gray-600'}`}
                        >
                            <RefreshCw size={16}/> Recuperar Inactivos
                        </button>
                    </div>

                    <div className="flex flex-col md:flex-row h-full gap-6 overflow-hidden">
                        
                        <div className="flex-1 bg-white rounded-2xl rounded-tl-none border border-gray-200 shadow-sm flex flex-col overflow-hidden relative">
                            
                            <div className="p-4 bg-gray-50 border-b border-gray-200 flex flex-col xl:flex-row gap-4 justify-between items-center">
                                <div className="flex gap-2 w-full xl:w-auto overflow-x-auto items-center">
                                    {activeTab === 'journey' ? (
                                        <button 
                                            onClick={() => isEditingConfig ? handleSaveConfig() : setIsEditingConfig(true)}
                                            className={`px-3 py-2 rounded-lg text-xs font-bold uppercase shadow-sm flex items-center gap-2 transition-all ${
                                                isEditingConfig ? 'bg-green-600 text-white hover:bg-green-700' : 'bg-white text-blue-700 border border-blue-200 hover:bg-blue-100'
                                            }`}
                                        >
                                            {isEditingConfig ? <Save size={14}/> : <Settings size={14}/>}
                                            {isEditingConfig ? 'Guardar' : 'Configurar'}
                                        </button>
                                    ) : (
                                        <>
                                            <button onClick={() => setFilterType('inactive')} className={`px-3 py-2 rounded-lg text-[10px] font-bold uppercase whitespace-nowrap ${filterType === 'inactive' ? 'bg-slate-800 text-white' : 'bg-white border text-gray-500'}`}>Inactivos</button>
                                            <button onClick={() => setFilterType('pending')} className={`px-3 py-2 rounded-lg text-[10px] font-bold uppercase whitespace-nowrap ${filterType === 'pending' ? 'bg-slate-800 text-white' : 'bg-white border text-gray-500'}`}>Pendientes</button>
                                            <button onClick={() => setFilterType('new')} className={`px-3 py-2 rounded-lg text-[10px] font-bold uppercase whitespace-nowrap ${filterType === 'new' ? 'bg-slate-800 text-white' : 'bg-white border text-gray-500'}`}>Nuevos (Mes)</button>
                                            
                                            {/* DATE RANGE FILTERS */}
                                            <div className="flex items-center gap-1 border-l border-gray-300 pl-2 ml-2">
                                                <input 
                                                    type="date" 
                                                    className="p-1 border rounded text-[10px] w-24" 
                                                    value={filterDateStart} 
                                                    onChange={e => setFilterDateStart(e.target.value)} 
                                                    title="Fecha Desde"
                                                />
                                                <span className="text-[10px]">-</span>
                                                <input 
                                                    type="date" 
                                                    className="p-1 border rounded text-[10px] w-24" 
                                                    value={filterDateEnd} 
                                                    onChange={e => setFilterDateEnd(e.target.value)}
                                                    title="Fecha Hasta" 
                                                />
                                            </div>
                                        </>
                                    )}
                                </div>
                                <div className="relative w-full xl:w-64">
                                    <Search className="absolute left-2 top-2 text-slate-500" size={16}/>
                                    <input 
                                        className="w-full pl-8 pr-4 py-2 border border-black bg-white text-black rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 font-bold placeholder-gray-500"
                                        placeholder="Buscar cliente..."
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="flex-1 overflow-auto bg-white custom-scrollbar pb-16">
                                {isEditingConfig && activeTab === 'journey' ? (
                                    <div className="p-6 space-y-6 max-w-4xl mx-auto">
                                        <div className="bg-white border border-black p-4 rounded-xl text-sm text-black mb-6">
                                            <p className="font-bold mb-1 flex items-center"><Settings size={14} className="mr-1"/> Editando Secuencia:</p>
                                            <ul className="list-disc pl-5 space-y-1 text-xs">
                                                <li>Usa <strong>[Nombre]</strong> para personalizar.</li>
                                            </ul>
                                        </div>
                                        {journeySteps.sort((a,b) => a.stage - b.stage).map((step) => (
                                            <div key={step.id} className="border-2 border-black rounded-xl p-5 bg-white shadow-sm relative group">
                                                <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <button onClick={() => handleDeleteStep(step.id)} className="text-red-600 hover:text-red-800 p-2"><Trash2 size={18}/></button>
                                                </div>
                                                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 mb-4">
                                                    <div className="md:col-span-1">
                                                        <label className="block text-[10px] font-bold uppercase text-black mb-1">Etapa</label>
                                                        <input type="number" className="w-full p-2 border border-black rounded font-bold text-center bg-white text-black" value={step.stage} onChange={e => handleUpdateStep(step.id, 'stage', Number(e.target.value))} />
                                                    </div>
                                                    <div className="md:col-span-2">
                                                        <label className="block text-[10px] font-bold uppercase text-black mb-1">Día Offset</label>
                                                        <input type="number" className="w-full p-2 border border-black rounded font-bold text-center bg-white text-black" value={step.dayOffset} onChange={e => handleUpdateStep(step.id, 'dayOffset', Number(e.target.value))} />
                                                    </div>
                                                    <div className="md:col-span-9">
                                                        <label className="block text-[10px] font-bold uppercase text-black mb-1">Título Interno</label>
                                                        <input className="w-full p-2 border border-black rounded font-bold bg-white text-black" value={step.title} onChange={e => handleUpdateStep(step.id, 'title', e.target.value)} />
                                                    </div>
                                                </div>
                                                <div className="space-y-3">
                                                    <div>
                                                        <label className="block text-[10px] font-bold uppercase text-black mb-1">Asunto</label>
                                                        <input className="w-full p-2 border border-black rounded font-medium bg-white text-black" value={step.subject} onChange={e => handleUpdateStep(step.id, 'subject', e.target.value)} />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[10px] font-bold uppercase text-black mb-1">Cuerpo</label>
                                                        <textarea className="w-full p-2 border border-black rounded font-medium bg-white text-black text-sm h-24 resize-y" value={step.body} onChange={e => handleUpdateStep(step.id, 'body', e.target.value)} />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[10px] font-bold uppercase text-black mb-1">Nota Adjunto</label>
                                                        <input className="w-full p-2 border border-black bg-white rounded text-xs text-black" value={step.attachmentNote || ''} onChange={e => handleUpdateStep(step.id, 'attachmentNote', e.target.value)} />
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                        <button onClick={handleAddStep} className="w-full py-4 border-2 border-dashed border-black rounded-xl text-black font-bold hover:bg-gray-50 transition-all flex items-center justify-center gap-2">
                                            <Plus size={20}/> Agregar Nuevo Paso
                                        </button>
                                    </div>
                                ) : (
                                    <table className="w-full text-sm text-left">
                                        <thead className="bg-white text-gray-500 font-bold uppercase text-xs sticky top-0 z-10 shadow-sm">
                                            <tr>
                                                <th className="p-3 text-center w-12 bg-white">
                                                    <button onClick={toggleSelectAll} className="hover:text-blue-600 transition-colors">
                                                        {selectedClientIds.length > 0 && selectedClientIds.length === currentList.length ? <CheckSquare size={18}/> : <Square size={18}/>}
                                                    </button>
                                                </th>
                                                <th className="p-3 pl-4">Cliente</th>
                                                <th className="p-3 text-center">Estado / Etapa</th>
                                                <th className="p-3 text-center">Acción</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {(paginatedList as any[]).map((item) => {
                                                const isJourney = activeTab === 'journey';
                                                const client = isJourney ? item.client : item;
                                                const step = isJourney ? item.nextStep : null;
                                                const daysSince = Math.ceil((new Date().getTime() - new Date(client.createdAt).getTime()) / (1000 * 60 * 60 * 24));
                                                
                                                const isSelected = selectedClientIds.includes(client.id);

                                                return (
                                                    <tr key={client.id} className={`transition-colors ${isSelected ? 'bg-blue-50 hover:bg-blue-100' : 'hover:bg-blue-50/50'}`}>
                                                        <td className="p-3 text-center">
                                                            <button onClick={() => toggleSelectClient(client.id)} className={`transition-colors ${isSelected ? 'text-blue-600' : 'text-gray-300'}`}>
                                                                {isSelected ? <CheckSquare size={18}/> : <Square size={18}/>}
                                                            </button>
                                                        </td>
                                                        <td className="p-3 pl-4">
                                                            <p className="font-bold text-slate-900 text-sm">{client.nombre} {client.apellido}</p>
                                                            <p className="text-xs text-gray-500">{client.email}</p>
                                                        </td>
                                                        <td className="p-3 text-center">
                                                            {isJourney ? (
                                                                <div>
                                                                    <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-[10px] font-bold uppercase border border-blue-200">
                                                                        {step.title}
                                                                    </span>
                                                                    <p className="text-[9px] text-gray-400 mt-1">Día {daysSince}</p>
                                                                </div>
                                                            ) : (
                                                                <div>
                                                                    <span className="bg-gray-100 text-gray-600 px-2 py-1 rounded text-[10px] font-bold uppercase">
                                                                        {filterType === 'new' ? 'Nuevo Cliente' : 'Inactivo'}
                                                                    </span>
                                                                    <p className="text-[9px] text-gray-400 mt-1">{daysSince} días sin contacto</p>
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="p-3 text-center">
                                                            {isJourney ? (
                                                                <button 
                                                                    onClick={() => handleSendJourneyEmail(client, step)}
                                                                    className="bg-slate-900 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-slate-800 shadow-sm flex items-center gap-2 mx-auto"
                                                                >
                                                                    <Send size={12}/> Enviar
                                                                </button>
                                                            ) : (
                                                                <div className="flex gap-2 justify-center">
                                                                    <button 
                                                                        onClick={() => handleCopy(currentTemplate.body.replace('[Nombre]', client.nombre), client.id)}
                                                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center ${copiedId === client.id ? 'bg-green-100 text-green-700 border-green-200' : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'}`}
                                                                    >
                                                                        {copiedId === client.id ? <Check size={12}/> : <Copy size={12}/>}
                                                                    </button>
                                                                    {client.email && (
                                                                        <button 
                                                                            onClick={() => handleSendRecoveryEmail(client)}
                                                                            className="bg-slate-900 text-white px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-slate-800 shadow-sm flex items-center"
                                                                        >
                                                                            <Send size={12}/>
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            )}
                                                            {isJourney && step.attachmentNote && (
                                                                <p className="text-[9px] text-orange-500 mt-1 font-bold">⚠️ {step.attachmentNote}</p>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                            {paginatedList.length === 0 && (
                                                <tr><td colSpan={4} className="p-10 text-center text-gray-400 font-medium text-sm">No hay clientes pendientes para esta campaña (verifique email válido).</td></tr>
                                            )}
                                        </tbody>
                                    </table>
                                )}
                            </div>

                            <div className="p-3 border-t border-gray-200 bg-gray-50 flex justify-between items-center text-xs text-gray-500 relative">
                                {/* BULK SEND BAR */}
                                {selectedClientIds.length > 0 && (
                                    <div className="absolute inset-0 bg-slate-900 text-white flex items-center justify-between px-6 z-20 animate-slideUp shadow-lg">
                                        <div className="flex items-center gap-4">
                                            <button onClick={() => setSelectedClientIds([])} className="hover:text-red-400 transition-colors"><X size={20}/></button>
                                            <div className="flex items-center gap-2">
                                                <CheckSquare size={18} className="text-green-400"/>
                                                <span className="font-bold text-sm">{selectedClientIds.length} seleccionados</span>
                                            </div>
                                        </div>
                                        <button 
                                            onClick={handleBulkSend}
                                            className="bg-white text-slate-900 px-4 py-2 rounded-lg font-bold text-xs uppercase flex items-center gap-2 hover:bg-gray-200 transition-colors shadow-md"
                                        >
                                            <MailCheck size={16}/> Enviar Lote (BCC)
                                        </button>
                                    </div>
                                )}

                                {!isEditingConfig && totalPages > 1 && (
                                    <>
                                        <span>Página {page} de {totalPages}</span>
                                        <div className="flex gap-2">
                                            <button 
                                                onClick={() => setPage(p => Math.max(1, p - 1))}
                                                disabled={page === 1}
                                                className="p-1.5 rounded bg-white border border-gray-300 disabled:opacity-50 hover:bg-gray-100"
                                            >
                                                <ChevronLeft size={16}/>
                                            </button>
                                            <button 
                                                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                                disabled={page === totalPages}
                                                className="p-1.5 rounded bg-white border border-gray-300 disabled:opacity-50 hover:bg-gray-100"
                                            >
                                                <ChevronRight size={16}/>
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* SIDEBAR TEMPLATES */}
                        {activeTab === 'recovery' && (
                            <div className="w-full md:w-96 bg-slate-50 p-4 rounded-2xl border border-gray-200 flex flex-col h-full shrink-0">
                                <div className="flex justify-between items-center mb-4">
                                    <h3 className="font-bold text-slate-900 uppercase text-xs tracking-widest">Estrategias Predefinidas</h3>
                                    {isEditingTemplate && (
                                        <button onClick={handleResetRecoveryTemplates} className="text-[10px] text-red-500 underline">Resetear</button>
                                    )}
                                </div>
                                <div className="space-y-2 mb-4 overflow-y-auto max-h-60 custom-scrollbar">
                                    {recoveryTemplates.map((temp: any) => (
                                        <div 
                                            key={temp.id}
                                            onClick={() => { setSelectedTemplateId(temp.id); setIsEditingTemplate(false); }}
                                            className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center gap-2 ${
                                                selectedTemplateId === temp.id 
                                                ? 'bg-blue-600 text-white border-blue-600 shadow-md' 
                                                : 'bg-white text-gray-600 border-gray-200 hover:bg-white/80'
                                            }`}
                                        >
                                            <BookOpen size={14} className={selectedTemplateId === temp.id ? 'text-white' : 'text-gray-400'}/>
                                            <p className="font-bold text-xs truncate">{temp.name}</p>
                                        </div>
                                    ))}
                                </div>
                                
                                <div className="flex justify-between items-center mb-2">
                                    <h3 className="font-bold text-slate-900 uppercase text-xs tracking-widest">
                                        {isEditingTemplate ? 'Editando Mensaje' : 'Vista Previa'}
                                    </h3>
                                    <button 
                                        onClick={() => isEditingTemplate ? handleSaveRecoveryTemplates() : setIsEditingTemplate(true)}
                                        className={`text-[10px] font-bold px-2 py-1 rounded flex items-center gap-1 transition-all ${isEditingTemplate ? 'bg-green-600 text-white' : 'text-blue-600 hover:bg-blue-100'}`}
                                    >
                                        {isEditingTemplate ? <Save size={12}/> : <Edit2 size={12}/>}
                                        {isEditingTemplate ? 'Guardar' : 'Editar'}
                                    </button>
                                </div>

                                <div className="flex-1 bg-white p-4 rounded-xl border border-gray-200 shadow-inner overflow-y-auto flex flex-col gap-3">
                                    {isEditingTemplate ? (
                                        <>
                                            <div>
                                                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">Asunto</label>
                                                <input 
                                                    className="w-full p-2 border border-gray-300 rounded text-sm bg-gray-50 focus:ring-1 focus:ring-blue-500 outline-none"
                                                    value={currentTemplate.subject}
                                                    onChange={(e) => handleUpdateRecoveryTemplate('subject', e.target.value)}
                                                />
                                            </div>
                                            <div className="flex-1 flex flex-col">
                                                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">Cuerpo (Usa [Nombre])</label>
                                                <textarea 
                                                    className="w-full p-2 border border-gray-300 rounded text-sm bg-gray-50 focus:ring-1 focus:ring-blue-500 outline-none flex-1 resize-none font-mono"
                                                    value={currentTemplate.body}
                                                    onChange={(e) => handleUpdateRecoveryTemplate('body', e.target.value)}
                                                />
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <div className="border-b border-gray-100 pb-2">
                                                <span className="text-[10px] font-bold text-gray-400 uppercase">Asunto:</span>
                                                <p className="text-sm font-bold text-slate-800 leading-tight">{currentTemplate.subject}</p>
                                            </div>
                                            <div className="font-mono text-[11px] text-gray-600 whitespace-pre-wrap leading-relaxed">
                                                {currentTemplate.body.replace('[Nombre]', 'Juan').replace('[Nombre Cliente]', 'Juan')}
                                            </div>
                                            <p className="mt-auto text-[9px] text-gray-400 italic text-center pt-2">
                                                * Se reemplazará [Nombre] por el nombre real.
                                            </p>
                                        </>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* PREVIEW EMAIL MODAL */}
            {previewEmail.isOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-60 backdrop-blur-sm p-4 animate-fadeIn">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col h-[80vh]">
                        <div className="bg-slate-900 p-4 text-white flex justify-between items-center">
                            <h3 className="font-bold flex items-center gap-2"><Mail size={18}/> Vista Previa & Edición</h3>
                            <button onClick={() => setPreviewEmail({ ...previewEmail, isOpen: false })} className="hover:text-gray-300"><X size={20}/></button>
                        </div>
                        <div className="flex-1 p-6 overflow-y-auto space-y-4">
                            <div className="bg-blue-50 p-3 rounded-lg text-sm border border-blue-100">
                                <span className="font-bold text-blue-800">Para: </span> {previewEmail.client?.email}
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Asunto</label>
                                <input 
                                    className="w-full p-2 border border-gray-300 rounded font-bold text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
                                    value={previewEmail.subject}
                                    onChange={(e) => setPreviewEmail({ ...previewEmail, subject: e.target.value })}
                                />
                            </div>
                            <div className="flex-1 flex flex-col">
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Mensaje</label>
                                <textarea 
                                    className="w-full p-3 border border-gray-300 rounded h-64 resize-none font-mono text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                                    value={previewEmail.body}
                                    onChange={(e) => setPreviewEmail({ ...previewEmail, body: e.target.value })}
                                />
                            </div>
                        </div>
                        <div className="p-4 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
                            <button onClick={() => setPreviewEmail({ ...previewEmail, isOpen: false })} className="px-4 py-2 text-gray-600 font-bold hover:bg-gray-200 rounded-lg">Cancelar</button>
                            <button 
                                onClick={confirmSendEmail}
                                className="px-6 py-2 bg-slate-900 text-white font-bold rounded-lg hover:bg-slate-800 shadow-lg flex items-center gap-2"
                            >
                                <ExternalLink size={16}/> Confirmar y Abrir Correo
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default MarketingManager;
