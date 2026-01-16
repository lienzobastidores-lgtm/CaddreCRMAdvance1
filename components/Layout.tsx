
import React, { useState, useEffect, useRef } from 'react';
import { LayoutDashboard, Users, FileText, PlusCircle, BarChart3, Bot, Menu, X, LogOut, Save, User as UserIcon, Lock, Mail, Eye, EyeOff, Wallet, Briefcase, Settings, Calculator, Package, Contact, CalendarCheck, Bell, ChevronRight, ShieldCheck, Zap, Truck, Cloud, CloudOff, AlertTriangle, ExternalLink, Check } from 'lucide-react';
import { auth, User } from '../services/auth';
import { db } from '../services/db';
import { TeamRole, Notification } from '../types';
import { firebaseService } from '../services/firebase';

interface LayoutProps {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  toggleAssistant: () => void;
  onLogout: () => void;
}

const Layout: React.FC<LayoutProps> = ({ children, activeTab, setActiveTab, toggleAssistant, onLogout }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const [userData, setUserData] = useState<User | null>(null);
  const [userRole, setUserRole] = useState<TeamRole>('Gerencia');
  const [showPassword, setShowPassword] = useState(false);

  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [isOnline, setIsOnline] = useState(true);
  const [isCloudConnected, setIsCloudConnected] = useState(firebaseService.isConnected());
  const [firebaseConfigInput, setFirebaseConfigInput] = useState('');
  
  // NEW: State for Profile Menu Dropdown (Replaces CSS hover)
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);

  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clickBuffer = useRef(0);
  const activityInterval = useRef<ReturnType<typeof setInterval> | null>(null);

  const [editForm, setEditForm] = useState({
    username: '',
    email: '',
    password: ''
  });

  useEffect(() => {
    const user = auth.getUser();
    setUserData(user);
    if (user) {
      setUserRole(user.role || 'Gerencia');
      setEditForm({
        username: user.username,
        email: user.email,
        password: user.password || ''
      });
      fetchNotifications(user.email);
    }
    
    // --- TELEMETRY: GLOBAL CLICK TRACKER ---
    const handleGlobalClick = () => {
        clickBuffer.current += 1;
    };
    
    window.addEventListener('click', handleGlobalClick);

    // Flush clicks to DB every 60 seconds (1 minute)
    activityInterval.current = setInterval(() => {
        if (user && user.email && clickBuffer.current > 0) {
            db.logUserActivity(user.email, clickBuffer.current);
            clickBuffer.current = 0; // Reset buffer after log
        }
    }, 60000); 

    const interval = setInterval(() => {
        if(user && user.email) fetchNotifications(user.email);
    }, 5000);

    const TWO_HOURS_MS = 2 * 60 * 60 * 1000; 
    
    const resetIdleTimer = () => {
      if (!isOnline) setIsOnline(true);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      
      idleTimerRef.current = setTimeout(() => {
        setIsOnline(false); 
      }, TWO_HOURS_MS);
    };

    window.addEventListener('mousemove', resetIdleTimer);
    window.addEventListener('keydown', resetIdleTimer);
    window.addEventListener('click', resetIdleTimer);
    
    resetIdleTimer();

    return () => {
      clearInterval(interval);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      if (activityInterval.current) clearInterval(activityInterval.current);
      window.removeEventListener('mousemove', resetIdleTimer);
      window.removeEventListener('keydown', resetIdleTimer);
      window.removeEventListener('click', resetIdleTimer);
      window.removeEventListener('click', handleGlobalClick);
      
      // Flush remaining clicks on unmount
      if (user && user.email && clickBuffer.current > 0) {
          db.logUserActivity(user.email, clickBuffer.current);
      }
    };
  }, [isAdminModalOpen, isOnline]); 

  const fetchNotifications = (email: string) => {
      const notes = db.getNotifications(email);
      notes.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setNotifications(notes);
      setUnreadCount(notes.filter(n => !n.read).length);
  };

  const handleMarkRead = () => {
      if(userData?.email) {
          db.markNotificationsRead(userData.email);
          fetchNotifications(userData.email); 
      }
  };

  const handleToggleNotifications = () => {
      if(!showNotifications && unreadCount > 0) {
          handleMarkRead(); 
      }
      setShowNotifications(!showNotifications);
      setIsProfileMenuOpen(false); // Close other menu
  };

  const handleNotificationClick = (n: Notification) => {
      if (n.link) {
          if (n.link.startsWith('/client/')) {
              // Extract ID from /client/123
              const clientId = parseInt(n.link.split('/')[2]);
              // We need a way to tell the app to open this client.
              // Assuming App.tsx handles this via props passed down or we set activeTab
              setActiveTab('clients');
              // Triggering custom event for App to catch and select client
              window.dispatchEvent(new CustomEvent('navigate_to_client', { detail: { clientId } }));
          } else if (n.link === '/quotes') {
              setActiveTab('quotes');
          }
      }
      setShowNotifications(false);
  };

  const handleSaveCloudConfig = () => {
      if (!firebaseConfigInput) return alert("Pega la configuración primero.");
      const success = firebaseService.saveConfig(firebaseConfigInput);
      if (success) {
          setIsCloudModalOpen(false);
          setIsCloudConnected(true);
      }
  };

  const handleDisconnectCloud = () => {
      if (confirm("¿Desconectar de la nube? Volverás a modo 100% local.")) {
          firebaseService.clearConfig();
          setIsCloudConnected(false);
          setIsCloudModalOpen(false);
      }
  };

  const allMenuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'new-quote', label: 'Nueva Cotización', icon: PlusCircle },
    { id: 'quotes', label: 'Cotizaciones', icon: FileText },
    { id: 'production', label: 'Taller / Producción', icon: Truck, restricted: false }, 
    { id: 'clients', label: 'Clientes', icon: Users },
    { id: 'stock', label: 'Stock / Inventario', icon: Package },
    { id: 'tasks', label: 'Tareas y Agenda', icon: CalendarCheck },
    { id: 'expenses', label: 'Gastos Operativos', icon: Wallet, restricted: true },
    { id: 'suppliers', label: 'Proveedores', icon: Briefcase, restricted: true },
    { id: 'parameters', label: 'Rentabilidad', icon: Calculator, restricted: true },
    { id: 'stats', label: 'Estadísticas', icon: BarChart3, restricted: true },
    { id: 'team', label: 'Equipo de Soporte', icon: Contact, restricted: false },
    { id: 'marketing', label: 'Marketing (Email)', icon: Zap, restricted: false },
  ];

  const menuItems = allMenuItems.filter(item => {
      if (['Embalaje', 'Taller', 'Logística', 'Depósito'].includes(userRole)) {
          return item.id === 'production';
      }
      if (userRole === 'Vendedor') {
          if (item.restricted) return false;
          if (item.id === 'team') return false; 
      }
      return true;
  });

  const handleNavClick = (id: string) => {
    setActiveTab(id);
    setIsSidebarOpen(false); 
  };

  const handleSaveAdmin = () => {
    if (!editForm.username || !editForm.email || !editForm.password) {
      alert("Todos los campos son obligatorios");
      return;
    }
    const updatedUser: User = {
      username: editForm.username,
      email: editForm.email,
      password: editForm.password,
      role: userRole
    };
    auth.updateUser(updatedUser);
    setUserData(updatedUser);
    alert("Datos actualizados correctamente.");
    setIsAdminModalOpen(false);
  };

  const handleLogoutClick = () => {
    onLogout();
  };

  const formatRoleLabel = (role: string) => {
      if (!role) return 'Usuario';
      return role.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
  };

  const getRoleBadgeStyle = (role: string) => {
      const r = role.toLowerCase();
      if (r.includes('gerencia') || r.includes('dueño')) return 'bg-slate-900 text-white border-slate-700';
      if (r.includes('vendedor')) return 'bg-blue-600 text-white border-blue-500';
      if (r.includes('logística') || r.includes('depósito') || r.includes('embalaje')) return 'bg-orange-500 text-white border-orange-400';
      if (r.includes('admin')) return 'bg-purple-600 text-white border-purple-500';
      return 'bg-gray-500 text-white border-gray-400';
  };

  const canEditEmail = userRole === 'Dueño' || userRole === 'Gerencia';

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden text-slate-900">
      
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-50 z-20 md:hidden transition-opacity"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      <aside 
        className={`
          fixed inset-y-0 left-0 z-30 w-64 bg-white flex flex-col shadow-2xl border-r border-gray-200 transform transition-transform duration-300 ease-in-out
          md:translate-x-0 md:static md:shadow-lg
          ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        `}
      >
        <div className="p-6 border-b border-gray-200 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">CADDRE<span className="text-blue-600">CRM</span></h1>
            <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                {isCloudConnected ? <span className="text-green-600 flex items-center gap-1"><Cloud size={10}/> Online</span> : <span className="text-orange-500 flex items-center gap-1"><CloudOff size={10}/> Local</span>}
                Gestión
            </p>
          </div>
          <button onClick={() => setIsSidebarOpen(false)} className="md:hidden text-gray-500">
            <X size={24} />
          </button>
        </div>
        
        <nav className="flex-1 py-6 px-3 space-y-2 overflow-y-auto custom-scrollbar">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all border ${
                  isActive 
                    ? 'bg-slate-900 text-white border-slate-900 shadow-md' 
                    : 'bg-white text-slate-600 border-transparent hover:bg-gray-100 hover:text-slate-900 hover:border-gray-200'
                }`}
              >
                <Icon size={20} className={isActive ? 'text-white' : 'text-slate-500'} />
                <span className="font-medium">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-gray-200 space-y-2">
          {/* CLOUD CONNECT BUTTON */}
          <button
            onClick={() => { setIsCloudModalOpen(true); setIsSidebarOpen(false); }}
            className={`w-full flex items-center justify-center space-x-2 text-xs font-bold py-2 rounded-lg transition-colors border ${isCloudConnected ? 'bg-green-50 text-green-700 border-green-200' : 'bg-gray-100 text-gray-600 border-gray-300 hover:bg-gray-200'}`}
          >
            {isCloudConnected ? <Cloud size={14}/> : <CloudOff size={14}/>}
            <span>{isCloudConnected ? 'Nube Conectada' : 'Conectar Nube'}</span>
          </button>

          <button
            onClick={() => { toggleAssistant(); setIsSidebarOpen(false); }}
            className="w-full flex items-center justify-center space-x-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white py-3 rounded-lg shadow-lg transition-all transform hover:scale-105 border border-purple-700"
          >
            <Bot size={20} />
            <span className="font-bold">Asistente IA</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 flex flex-col overflow-hidden relative">
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 md:px-8 shadow-sm relative z-40">
          
          <div className="flex items-center space-x-4">
            <button 
              onClick={() => setIsSidebarOpen(true)}
              className="p-2 -ml-2 text-gray-600 hover:bg-gray-100 rounded-lg md:hidden"
            >
              <Menu size={24} />
            </button>
            <h2 className="text-xl font-semibold text-gray-800 capitalize truncate">
              {menuItems.find(i => i.id === activeTab)?.label || 'Panel'}
            </h2>
          </div>

          <div className="flex items-center gap-4">
              <div className="relative">
                  <button 
                    onClick={handleToggleNotifications}
                    className={`p-2.5 rounded-full relative transition-all duration-300 ${
                        unreadCount > 0 
                        ? 'bg-red-50 text-red-600 hover:bg-red-100' 
                        : 'text-gray-500 hover:bg-gray-100'
                    }`}
                  >
                      <Bell size={24} />
                      {unreadCount > 0 && (
                          <span className="absolute top-2 right-2.5 w-2 h-2 bg-red-600 rounded-full border border-white"></span>
                      )}
                  </button>

                  {showNotifications && (
                      <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-2xl border border-gray-200 overflow-hidden z-50 animate-slideUp">
                          <div className="p-3 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                              <h4 className="text-xs font-bold text-gray-500 uppercase">Notificaciones</h4>
                              <button onClick={handleMarkRead} className="text-[10px] text-blue-600 font-bold hover:underline">Marcar leídas</button>
                          </div>
                          <div className="max-h-80 overflow-y-auto custom-scrollbar">
                              {notifications.length > 0 ? notifications.map(n => (
                                  <div 
                                      key={n.id} 
                                      onClick={() => handleNotificationClick(n)}
                                      className={`p-3 border-b border-gray-50 last:border-0 hover:bg-blue-50 cursor-pointer transition-colors ${!n.read ? 'bg-blue-50/30' : ''}`}
                                  >
                                      <div className="flex justify-between items-start mb-1">
                                          <span className="font-bold text-xs text-slate-800">{n.fromUser}</span>
                                          <span className="text-[9px] text-gray-400">{new Date(n.date).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                                      </div>
                                      <p className="text-xs text-gray-600 leading-tight">{n.message}</p>
                                  </div>
                              )) : (
                                  <div className="p-6 text-center text-gray-400 text-xs">Sin notificaciones</div>
                              )}
                          </div>
                      </div>
                  )}
              </div>

              {/* User Profile / Admin Trigger */}
              <div className="flex items-center gap-3 pl-4 border-l border-gray-200">
                  <div className="text-right hidden md:block">
                      <p className="text-sm font-bold text-gray-800 leading-none">{userData?.username || 'Usuario'}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{formatRoleLabel(userRole)}</p>
                  </div>
                  <div className="relative">
                      {/* FIX: Replaced group-hover with click toggle for better usability */}
                      <button 
                          onClick={() => { setIsProfileMenuOpen(!isProfileMenuOpen); setShowNotifications(false); }}
                          className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-white shadow-md transition-transform transform active:scale-95 ${getRoleBadgeStyle(userRole)}`}
                      >
                          {userData?.username?.charAt(0).toUpperCase() || <UserIcon size={20}/>}
                      </button>
                      
                      {/* Dropdown Menu */}
                      {isProfileMenuOpen && (
                          <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-gray-200 overflow-hidden z-50 animate-fadeIn">
                              <div className="p-3 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
                                  <p className="text-xs font-bold text-gray-500 uppercase">Cuenta</p>
                                  <button onClick={() => setIsProfileMenuOpen(false)} className="text-gray-400 hover:text-black"><X size={14}/></button>
                              </div>
                              {canEditEmail && (
                                  <button 
                                      onClick={() => { setIsAdminModalOpen(true); setIsProfileMenuOpen(false); }}
                                      className="w-full text-left px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                                  >
                                      <Settings size={16}/> Configuración
                                  </button>
                              )}
                              <button 
                                  onClick={handleLogoutClick}
                                  className="w-full text-left px-4 py-3 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2 font-bold"
                              >
                                  <LogOut size={16}/> Cerrar Sesión
                              </button>
                          </div>
                      )}
                  </div>
              </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-4 md:p-8 bg-gray-50 scroll-smooth custom-scrollbar relative">
            {children}
        </div>

        {/* MODALS */}
        {isCloudModalOpen && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-60 backdrop-blur-sm p-4 animate-fadeIn">
                <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-gray-200">
                    <h3 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                        <Cloud size={20} className="text-blue-600"/> Configuración de Nube (Firebase)
                    </h3>
                    
                    {!isCloudConnected ? (
                        <div className="space-y-4">
                            <p className="text-sm text-gray-600">
                                Para sincronizar datos en tiempo real entre dispositivos, pega tu configuración JSON de Firebase aquí.
                            </p>
                            <textarea 
                                className="w-full h-32 p-3 text-xs font-mono border border-gray-300 rounded-xl bg-gray-50 focus:ring-2 focus:ring-blue-500 outline-none"
                                placeholder='{"apiKey": "...", "projectId": "..."}'
                                value={firebaseConfigInput}
                                onChange={(e) => setFirebaseConfigInput(e.target.value)}
                            />
                            <div className="flex gap-2 justify-end">
                                <button onClick={() => setIsCloudModalOpen(false)} className="px-4 py-2 text-gray-500 font-bold text-xs hover:bg-gray-100 rounded-lg">Cancelar</button>
                                <button onClick={handleSaveCloudConfig} className="px-4 py-2 bg-blue-600 text-white font-bold text-xs rounded-lg hover:bg-blue-700 shadow-md">Conectar</button>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-4 text-center">
                            <div className="bg-green-50 text-green-700 p-4 rounded-xl border border-green-200">
                                <p className="font-bold flex items-center justify-center gap-2"><Check size={20}/> Conectado a Firebase</p>
                            </div>
                            <button onClick={handleDisconnectCloud} className="text-red-500 text-xs font-bold underline hover:text-red-700">Desconectar y volver a modo local</button>
                            <button onClick={() => setIsCloudModalOpen(false)} className="w-full px-4 py-2 bg-gray-100 text-gray-700 font-bold text-xs rounded-lg hover:bg-gray-200">Cerrar</button>
                        </div>
                    )}
                </div>
            </div>
        )}

        {isAdminModalOpen && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-60 backdrop-blur-sm p-4 animate-fadeIn">
                <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 border border-gray-200">
                    <h3 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                        <Settings size={20}/> Perfil de Usuario
                    </h3>
                    <div className="space-y-3">
                        <div>
                            <label className="text-xs font-bold text-gray-500 uppercase">Nombre</label>
                            <input className="w-full p-2 border border-gray-300 rounded-lg text-sm font-bold" value={editForm.username} onChange={e => setEditForm({...editForm, username: e.target.value})} />
                        </div>
                        <div>
                            <label className="text-xs font-bold text-gray-500 uppercase">Email</label>
                            <input className="w-full p-2 border border-gray-300 rounded-lg text-sm font-bold" value={editForm.email} onChange={e => setEditForm({...editForm, email: e.target.value})} />
                        </div>
                        <div>
                            <label className="text-xs font-bold text-gray-500 uppercase">Contraseña</label>
                            <div className="relative">
                                <input 
                                    type={showPassword ? "text" : "password"} 
                                    className="w-full p-2 border border-gray-300 rounded-lg text-sm font-bold pr-10" 
                                    value={editForm.password} 
                                    onChange={e => setEditForm({...editForm, password: e.target.value})} 
                                />
                                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-2 top-2 text-gray-400 hover:text-gray-600">
                                    {showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}
                                </button>
                            </div>
                        </div>
                        <div className="flex gap-2 justify-end pt-2">
                            <button onClick={() => setIsAdminModalOpen(false)} className="px-4 py-2 text-gray-500 font-bold text-xs hover:bg-gray-100 rounded-lg">Cancelar</button>
                            <button onClick={handleSaveAdmin} className="px-4 py-2 bg-slate-900 text-white font-bold text-xs rounded-lg hover:bg-slate-800 shadow-md">Guardar Cambios</button>
                        </div>
                    </div>
                </div>
            </div>
        )}

      </main>
    </div>
  );
};

export default Layout;
