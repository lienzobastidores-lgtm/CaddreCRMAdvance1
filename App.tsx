
import React, { useState, useEffect } from 'react';
import Layout from './components/Layout';
import Dashboard from './components/Dashboard';
import QuoteBuilder from './components/QuoteBuilder';
import ClientList from './components/ClientList';
import QuoteList from './components/QuoteList';
import Assistant from './components/Assistant';
import Login from './components/Login';
import AdvancedStats from './components/AdvancedStats';
import ExpensesManager from './components/ExpensesManager';
import ParametersManager from './components/ParametersManager';
import StockManager from './components/StockManager';
import TeamManager from './components/TeamManager';
import TaskManager from './components/TaskManager';
import ProductionManager from './components/ProductionManager'; // NEW
import MarketingManager from './components/MarketingManager'; // NEW
import { Quote, Client } from './types';
import { auth, User } from './services/auth';
import { db } from './services/db';
import { Save, User as UserIcon, Phone, AlertCircle } from 'lucide-react';

const App: React.FC = () => {
  // Initialize state directly to ensure persistence across reloads without flickering
  const [isAuthenticated, setIsAuthenticated] = useState(auth.isAuthenticated());
  const [activeTab, setActiveTab] = useState('dashboard');
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<number | null>(null);
  
  // State to hold the quote being edited
  const [editingQuote, setEditingQuote] = useState<Quote | null>(null);
  
  // State to hold the client we want to start a NEW quote for
  const [targetQuoteClient, setTargetQuoteClient] = useState<number | null>(null);

  // Onboarding State
  const [showProfileCompleteModal, setShowProfileCompleteModal] = useState(false);
  const [profileForm, setProfileForm] = useState({ fullName: '', phone: '' });

  useEffect(() => {
     checkProfileCompletion();
  }, [isAuthenticated]);

  const checkProfileCompletion = () => {
      if (!isAuthenticated) return;
      const user = auth.getUser();
      if (!user) return;
      
      // If user is a team member, check if profile is complete in DB
      // We match by email
      const teamMember = db.getTeamMemberByEmail(user.email);
      
      // If team member exists AND isProfileComplete is false (or undefined for logic safety)
      // AND not a Main Admin (Gerencia usually handles themselves, but logic applies)
      if (teamMember && teamMember.isProfileComplete === false) {
          setProfileForm({ fullName: teamMember.fullName, phone: teamMember.phone || '' });
          setShowProfileCompleteModal(true);
      }
  };

  const handleProfileUpdate = () => {
      const user = auth.getUser();
      if(!user) return;
      const teamMember = db.getTeamMemberByEmail(user.email);
      if (teamMember) {
          const updated = {
              ...teamMember,
              fullName: profileForm.fullName,
              phone: profileForm.phone,
              isProfileComplete: true
          };
          db.saveTeamMember(updated);
          setShowProfileCompleteModal(false);
          // Update Session User Name if changed
          const sessionUser = { ...user, username: profileForm.fullName };
          auth.updateUser(sessionUser);
      }
  };

  const handleLoginSuccess = () => {
    setIsAuthenticated(true);
    checkProfileCompletion();
  };

  const handleLogout = () => {
    auth.logout();
    setIsAuthenticated(false);
    setActiveTab('dashboard'); // Reset tab
  };

  const handleNavigateToClient = (id: number) => {
    setSelectedClientId(id);
    setActiveTab('clients');
  };

  const handleClearClientSelection = () => {
      setSelectedClientId(null);
  };

  const handleEditQuote = (quote: Quote) => {
    setEditingQuote(quote);
    setTargetQuoteClient(null); // Ensure we are not in "new quote for client" mode
    setActiveTab('new-quote');
  };

  const handleCreateQuoteForClient = (client: Client) => {
    setTargetQuoteClient(client.id);
    setEditingQuote(null); // Ensure we are not editing an existing quote
    setActiveTab('new-quote');
  };

  const handleClearEditingQuote = () => {
    setEditingQuote(null);
    setTargetQuoteClient(null);
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <Dashboard />;
      case 'new-quote':
        return (
          <QuoteBuilder 
            initialQuote={editingQuote} 
            initialClientId={targetQuoteClient}
            onClear={handleClearEditingQuote} 
          />
        );
      case 'quotes':
        return (
          <QuoteList 
            onNavigateToClient={handleNavigateToClient} 
            onEditQuote={handleEditQuote}
          />
        );
      case 'clients':
        return <ClientList 
          initialClientId={selectedClientId} 
          onEditQuote={handleEditQuote} 
          onCreateQuote={handleCreateQuoteForClient}
          onClearSelection={handleClearClientSelection}
        />;
      case 'expenses':
        return <ExpensesManager defaultTab="expenses" />;
      case 'suppliers':
        return <ExpensesManager defaultTab="suppliers" />;
      case 'stats':
        return <AdvancedStats />;
      case 'stock':
        return <StockManager />;
      case 'parameters':
        return <ParametersManager />;
      case 'team':
        return <TeamManager />;
      case 'tasks':
        return <TaskManager />;
      case 'production': // NEW
        return <ProductionManager />;
      case 'marketing': // NEW
        return <MarketingManager />;
      default:
        return <Dashboard />;
    }
  };

  if (!isAuthenticated) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <>
        <Layout 
        activeTab={activeTab} 
        setActiveTab={setActiveTab}
        toggleAssistant={() => setAssistantOpen(!assistantOpen)}
        onLogout={handleLogout}
        >
        {renderContent()}
        <Assistant 
            isOpen={assistantOpen} 
            onClose={() => setAssistantOpen(false)} 
        />
        </Layout>

        {/* ONBOARDING MODAL */}
        {showProfileCompleteModal && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-80 backdrop-blur-md p-4 animate-fadeIn">
                <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-8 border border-gray-200">
                    <div className="flex flex-col items-center mb-6">
                        <div className="bg-blue-100 p-3 rounded-full mb-3 text-blue-600">
                            <UserIcon size={32} />
                        </div>
                        <h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight text-center">Bienvenido al Sistema</h2>
                        <p className="text-sm text-gray-500 text-center mt-2 bg-blue-50 p-3 rounded-lg border border-blue-100 flex items-center">
                            <AlertCircle size={16} className="mr-2 text-blue-600"/>
                            Por favor, complete sus datos de perfil para continuar con el ingreso al sistema.
                        </p>
                    </div>

                    <div className="space-y-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-800 uppercase mb-1">Nombre Completo</label>
                            <input 
                                className="w-full p-3 border border-black rounded-lg bg-white text-black font-medium focus:ring-1 focus:ring-black outline-none"
                                value={profileForm.fullName}
                                onChange={e => setProfileForm({...profileForm, fullName: e.target.value})}
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-800 uppercase mb-1">Teléfono de Contacto</label>
                            <div className="relative">
                                <Phone className="absolute left-3 top-3 text-gray-400" size={18}/>
                                <input 
                                    className="w-full pl-10 p-3 border border-black rounded-lg bg-white text-black font-medium focus:ring-1 focus:ring-black outline-none"
                                    value={profileForm.phone}
                                    onChange={e => setProfileForm({...profileForm, phone: e.target.value})}
                                    placeholder="+54 9 ..."
                                />
                            </div>
                        </div>
                        <button 
                            onClick={handleProfileUpdate}
                            disabled={!profileForm.fullName || !profileForm.phone}
                            className="w-full bg-slate-900 text-white py-4 rounded-xl font-bold uppercase tracking-wide shadow-lg hover:bg-slate-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-4 flex items-center justify-center"
                        >
                            <Save size={18} className="mr-2"/> Guardar y Continuar
                        </button>
                    </div>
                </div>
            </div>
        )}
    </>
  );
};

export default App;
