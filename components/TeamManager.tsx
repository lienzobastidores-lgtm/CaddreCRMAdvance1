
import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../services/db';
import { auth } from '../services/auth';
import { TeamMember, TeamRole, QuoteStatus } from '../types';
import { Plus, Trash2, Edit2, X, User, Mail, Percent, Lock, Wallet, ArrowDownRight, ArrowUpRight, FileText, DollarSign, ExternalLink, Activity, BarChart2, Search, MousePointer, Clock, Calendar } from 'lucide-react';

const TeamManager: React.FC = () => {
  const [members, setMembers] = useState<TeamMember[]>([]);
  
  const [activeMainTab, setActiveMainTab] = useState<'team' | 'payments_report'>('team');
  const [activeRoleTab, setActiveRoleTab] = useState<TeamRole>('Vendedor');
  
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  
  const [viewingMember, setViewingMember] = useState<TeamMember | null>(null);
  const [detailTab, setDetailTab] = useState<'history' | 'actions' | 'audit'>('history');
  
  const [refresh, setRefresh] = useState(0);
  const currentUserRole = auth.getCurrentRole(); 

  const [formData, setFormData] = useState<Partial<TeamMember>>({
    fullName: '', email: '', phone: '', password: '', role: 'Vendedor', commissionScale: []
  });

  const [newTier, setNewTier] = useState({ from: '', to: '', pct: '' });

  // Payment Form State
  const [transactionAmount, setTransactionAmount] = useState('');
  const [transactionNote, setTransactionNote] = useState('');
  const [transactionType, setTransactionType] = useState<'payment' | 'advance'>('payment');
  const [editingTxId, setEditingTxId] = useState<string | null>(null); // NEW: To handle edits

  const [searchTerm, setSearchTerm] = useState('');

  const roles: TeamRole[] = ['Vendedor', 'Administrativo', 'Logística', 'Depósito', 'Embalaje', 'Ventas Marketing', 'Gerencia', 'Dueño'];

  useEffect(() => {
    setMembers(db.getTeamMembers());
  }, [refresh]);

  // When refresh happens, if we are viewing a member, update it from fresh data to ensure consistency
  useEffect(() => {
      if (viewingMember) {
          const freshMember = members.find(m => m.id === viewingMember.id);
          if (freshMember) {
              setViewingMember(freshMember);
          }
      }
  }, [members]);

  const filteredMembers = members.filter(m => {
      const matchRole = m.role === activeRoleTab;
      if (!searchTerm) return matchRole;
      const lower = searchTerm.toLowerCase();
      return matchRole && (m.fullName.toLowerCase().includes(lower) || m.email.toLowerCase().includes(lower));
  });

  const formatDateDisplay = (isoString: string) => {
      if(!isoString) return '-';
      return new Date(isoString).toLocaleDateString();
  };

  const handleOpenMemberModal = (member?: TeamMember) => {
    if (member) {
      setFormData(member); 
      setIsEditing(true);
    } else {
      setFormData({
        fullName: '', email: '', phone: '', password: '', role: activeRoleTab, commissionScale: []
      });
      setIsEditing(false);
    }
    setShowMemberModal(true);
  };

  const handleDeleteMember = (id: string) => {
    if (confirm("¿Estás seguro de eliminar este miembro del equipo?")) {
      db.deleteTeamMember(String(id)); 
      // Force instant reload from DB to ensure state consistency
      setMembers(db.getTeamMembers());
      setRefresh(prev => prev + 1); 
    }
  };

  const handleSaveMember = () => {
    if (!formData.fullName || !formData.email || !formData.role || !formData.password) {
      alert("Por favor complete: Nombre, Email, Rol y CONTRASEÑA.");
      return;
    }
    const memberToSave: TeamMember = {
      id: (isEditing && formData.id) ? formData.id : Date.now().toString(),
      fullName: formData.fullName!,
      email: formData.email!,
      phone: formData.phone || '',
      password: formData.password!,
      role: formData.role as TeamRole,
      isActive: true,
      joinedAt: formData.joinedAt || new Date().toISOString(),
      commissionScale: formData.role === 'Vendedor' ? formData.commissionScale : undefined,
      payments: formData.payments || [],
      isProfileComplete: formData.isProfileComplete ?? true
    };
    db.saveTeamMember(memberToSave);
    setShowMemberModal(false);
    setRefresh(prev => prev + 1);
  };

  const addCommissionTier = () => {
    if (!newTier.from || !newTier.to || !newTier.pct) return;
    const currentScale = formData.commissionScale || [];
    const newScale = [...currentScale, {
        id: Date.now().toString(),
        fromAmount: Number(newTier.from),
        toAmount: Number(newTier.to),
        percentage: Number(newTier.pct)
      }];
    setFormData({ ...formData, commissionScale: newScale });
    setNewTier({ from: '', to: '', pct: '' });
  };

  const removeCommissionTier = (id: string) => {
    const newScale = formData.commissionScale?.filter(t => t.id !== id) || [];
    setFormData({ ...formData, commissionScale: newScale });
  };

  // Helper to calculate total sales for a specific member
  const calculateTotalSalesForMember = (memberEmail: string) => {
      const allQuotes = db.getQuotes();
      return allQuotes
        .filter(q => q.sellerId === memberEmail && q.estado === QuoteStatus.ACCEPTED)
        .reduce((acc, q) => acc + q.total, 0);
  };

  const calculateFinance = (member: TeamMember) => {
      let earned = 0;
      
      if (member.role === 'Vendedor' && member.commissionScale) {
          const totalSales = calculateTotalSalesForMember(member.email); 
          
          const sortedTiers = [...member.commissionScale].sort((a,b) => b.fromAmount - a.fromAmount);
          const currentTier = sortedTiers.find(t => totalSales >= t.fromAmount);
          const pct = currentTier ? currentTier.percentage : 0;
          earned = totalSales * (pct / 100);
      }

      let paid = 0;
      let advances = 0;
      
      if (member.payments) {
          member.payments.forEach(p => {
              if (p.type === 'advance') advances += p.amount;
              else paid += p.amount;
          });
      }

      const balance = earned - (paid + advances);

      return { earned, paid, advances, balance };
  };

  const handleRegisterTransaction = () => {
      if (!viewingMember || !transactionAmount) return alert("Ingrese monto.");
      
      const amountNum = Number(transactionAmount);
      
      if (viewingMember.role === 'Vendedor' && transactionType === 'payment') {
          const finance = calculateFinance(viewingMember);
          // Only warn on NEW payments, not edits (too complex logic for now)
          if (!editingTxId && amountNum > finance.balance) {
              alert(`⚠️ ADVERTENCIA DE CAJA: Estás abonando $${amountNum.toLocaleString()} pero el saldo de comisiones disponible es $${finance.balance.toLocaleString()}.\n\nSe registrará de todas formas.`);
          }
      }

      const updatedMember = { ...viewingMember };
      if (!updatedMember.payments) updatedMember.payments = [];
      
      if (editingTxId) {
          // UPDATE EXISTING
          updatedMember.payments = updatedMember.payments.map(p => 
              p.id === editingTxId ? { ...p, amount: amountNum, note: transactionNote, type: transactionType } : p
          );
      } else {
          // ADD NEW
          updatedMember.payments.push({
              id: Date.now().toString(),
              date: new Date().toISOString(),
              type: transactionType,
              amount: amountNum,
              note: transactionNote || (transactionType === 'advance' ? 'Adelanto' : 'Liquidación')
          });
          
          // Log Expense only on NEW transaction to simplify expense logic
          const expenseDesc = `PAGO ${viewingMember.role === 'Vendedor' ? 'COMISIÓN' : 'SUELDO'}: ${viewingMember.fullName} - ${transactionNote || 'S/N'}`;
          db.saveExpense({
              id: '', 
              date: new Date().toISOString().split('T')[0],
              category: 'Sueldos', 
              description: expenseDesc,
              amount: amountNum
          });
      }

      db.saveTeamMember(updatedMember);
      setViewingMember(updatedMember);
      
      // Reset Form
      setTransactionAmount('');
      setTransactionNote('');
      setEditingTxId(null);
      
      setRefresh(prev => prev + 1);
      
      alert(editingTxId ? "Movimiento actualizado." : (transactionType === 'advance' ? "Adelanto registrado." : "Pago registrado."));
  };

  const handleEditTransaction = (tx: any) => {
      setTransactionAmount(tx.amount.toString());
      setTransactionNote(tx.note);
      setTransactionType(tx.type);
      setEditingTxId(tx.id);
      setDetailTab('actions'); // Switch tab to form
  };

  const handleDeleteTransaction = (txId: string) => {
      if(!viewingMember) return;
      if(confirm("¿Eliminar este movimiento de forma permanente?")) {
          // Clone member object deeply to ensure React detects change
          const updatedMember = { ...viewingMember };
          if(updatedMember.payments) {
              // Filter out the transaction
              updatedMember.payments = updatedMember.payments.filter(p => p.id !== txId);
              
              // Save to DB
              db.saveTeamMember(updatedMember);
              
              // Update local state immediately
              setViewingMember(updatedMember);
              
              // Trigger global refresh to update lists
              setRefresh(prev => prev + 1);
          }
      }
  };

  const handleOpenDetail = (memberId: string) => {
      const member = members.find(m => m.id === memberId);
      if(member) {
          setViewingMember(member);
          setDetailTab('history');
          setEditingTxId(null);
          setTransactionAmount('');
          setTransactionNote('');
      }
  };

  const getActivityData = (email: string) => {
      const allActivity = db.getUserActivity(email);
      // Group by date, show total per day
      const dailySummary: Record<string, number> = {};
      const hourlySummary: Record<string, number> = {}; // "YYYY-MM-DD HH" -> count
      let totalClicks = 0;
      let hourCounts: Record<number, number> = {};

      allActivity.forEach(a => {
          dailySummary[a.date] = (dailySummary[a.date] || 0) + a.actionsCount;
          hourlySummary[`${a.date} ${a.hour}`] = (hourlySummary[`${a.date} ${a.hour}`] || 0) + a.actionsCount;
          totalClicks += a.actionsCount;
          hourCounts[a.hour] = (hourCounts[a.hour] || 0) + a.actionsCount;
      });

      // Sort dates desc
      const dates = Object.keys(dailySummary).sort((a,b) => new Date(b).getTime() - new Date(a).getTime());
      
      // Calculate Stats
      const activeHour = Object.keys(hourCounts).reduce((a, b) => hourCounts[Number(a)] > hourCounts[Number(b)] ? a : b, '0');
      const activeDate = dates.length > 0 ? dates.reduce((a, b) => dailySummary[a] > dailySummary[b] ? a : b) : '-';

      return { dates, dailySummary, hourlySummary, totalClicks, activeHour, activeDate };
  };

  const tabClass = (isActive: boolean) => 
    `px-4 py-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${isActive ? 'bg-slate-900 text-white shadow-md' : 'bg-white text-gray-500 hover:bg-gray-100'}`;
  const inputClass = "w-full p-2.5 bg-white text-black border border-black rounded-lg focus:outline-none focus:ring-1 focus:ring-black text-sm font-medium placeholder-gray-400";
  const labelClass = "block text-xs font-bold text-gray-800 mb-1 uppercase tracking-wide";

  const globalPayments = useMemo(() => {
      const allTx: { memberId: string, memberName: string, role: string, date: string, type: string, amount: number, note: string }[] = [];
      members.forEach(m => {
          if(m.payments) {
              m.payments.forEach(p => {
                  allTx.push({
                      memberId: m.id,
                      memberName: m.fullName,
                      role: m.role,
                      date: p.date,
                      type: p.type,
                      amount: p.amount,
                      note: p.note
                  });
              });
          }
      });
      return allTx.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [members, refresh]);


  return (
    <div className="flex flex-col h-[calc(100vh-140px)]">
      
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 gap-4 border-b border-gray-200 pb-4">
        <div>
          <h2 className="text-3xl font-bold text-slate-900 tracking-tight uppercase">Equipo de Soporte</h2>
          <p className="text-gray-500 text-sm">Gestión de personal y liquidación de comisiones.</p>
        </div>
        
        <div className="flex bg-gray-100 p-1 rounded-xl">
            <button 
                onClick={() => setActiveMainTab('team')}
                className={`px-6 py-2 rounded-lg text-sm font-bold transition-all ${activeMainTab === 'team' ? 'bg-white shadow text-slate-900' : 'text-gray-500'}`}
            >
                <User size={16} className="inline mr-2 mb-0.5"/> Roles y Miembros
            </button>
            <button 
                onClick={() => setActiveMainTab('payments_report')}
                className={`px-6 py-2 rounded-lg text-sm font-bold transition-all ${activeMainTab === 'payments_report' ? 'bg-white shadow text-slate-900' : 'text-gray-500'}`}
            >
                <FileText size={16} className="inline mr-2 mb-0.5"/> Reporte de Pagos
            </button>
        </div>

        {activeMainTab === 'team' && (currentUserRole === 'Gerencia' || currentUserRole === 'Dueño') && (
            <button 
            onClick={() => handleOpenMemberModal()}
            className="bg-slate-900 text-white px-6 py-2.5 rounded-lg font-bold text-sm flex items-center shadow-lg hover:bg-slate-800 transition-all border border-slate-900"
            >
            <Plus size={18} className="mr-2" /> Agregar Miembro
            </button>
        )}
      </div>

      {activeMainTab === 'payments_report' && (
          <div className="flex-1 bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden flex flex-col animate-fadeIn">
              <div className="p-6 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
                  <h3 className="font-bold text-slate-900 uppercase text-sm">Historial Global de Movimientos</h3>
                  <div className="text-xs font-bold text-gray-500 bg-white px-3 py-1 rounded border border-gray-200">
                      Total Movimientos: {globalPayments.length}
                  </div>
              </div>
              <div className="flex-1 overflow-y-auto custom-scrollbar">
                  <table className="w-full text-sm text-left">
                      <thead className="bg-white text-gray-500 font-bold uppercase text-xs sticky top-0 z-10 shadow-sm">
                          <tr>
                              <th className="p-4">Fecha</th>
                              <th className="p-4">Miembro</th>
                              <th className="p-4">Rol</th>
                              <th className="p-4 text-center">Tipo</th>
                              <th className="p-4">Nota</th>
                              <th className="p-4 text-right">Monto</th>
                          </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                          {globalPayments.map((tx, idx) => (
                              <tr key={idx} className="hover:bg-gray-50 transition-colors">
                                  <td className="p-4 text-gray-500">{formatDateDisplay(tx.date)}</td>
                                  <td className="p-4 font-bold text-slate-900">
                                      <button onClick={() => handleOpenDetail(tx.memberId)} className="hover:text-blue-600 hover:underline flex items-center gap-1">
                                          {tx.memberName} <ExternalLink size={12}/>
                                      </button>
                                  </td>
                                  <td className="p-4 text-xs">
                                      <span className="bg-gray-100 text-gray-600 px-2 py-1 rounded">{tx.role}</span>
                                  </td>
                                  <td className="p-4 text-center">
                                      <span className={`px-2 py-1 rounded text-[10px] font-black uppercase ${
                                          tx.type === 'advance' ? 'bg-orange-100 text-orange-700' : 'bg-green-100 text-green-700'
                                      }`}>
                                          {tx.type === 'advance' ? 'Adelanto' : 'Liquidación'}
                                      </span>
                                  </td>
                                  <td className="p-4 text-gray-600 italic">{tx.note}</td>
                                  <td className="p-4 text-right font-bold text-slate-800">${tx.amount.toLocaleString()}</td>
                              </tr>
                          ))}
                          {globalPayments.length === 0 && (
                              <tr><td colSpan={6} className="p-8 text-center text-gray-400">No hay movimientos registrados en el sistema.</td></tr>
                          )}
                      </tbody>
                  </table>
              </div>
          </div>
      )}

      {activeMainTab === 'team' && (
          <div className="flex flex-col h-full animate-fadeIn">
            <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-4">
                <div className="flex overflow-x-auto gap-2 pb-2 w-full md:w-auto">
                    {roles.map(role => (
                    <button 
                        key={role} 
                        onClick={() => { setActiveRoleTab(role); setSearchTerm(''); }}
                        className={tabClass(activeRoleTab === role)}
                    >
                        {role}
                    </button>
                    ))}
                </div>
                {/* SEARCH BAR TEAM */}
                <div className="relative w-full md:w-64">
                    <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
                    <input 
                        className="w-full pl-10 pr-4 py-2 border border-black bg-white text-black rounded-lg text-sm font-bold focus:outline-none focus:ring-1 focus:ring-black placeholder-gray-500"
                        placeholder="Buscar miembro..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>

            <div className="flex-1 bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                <div className="overflow-y-auto flex-1 p-6 custom-scrollbar">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredMembers.map(member => {
                        const finance = calculateFinance(member);
                        return (
                        <div key={member.id} className="border border-gray-200 rounded-xl p-5 hover:shadow-lg transition-all bg-white flex flex-col justify-between group">
                            <div>
                                <div className="flex justify-between items-start mb-3">
                                    <div className="flex items-center gap-3">
                                        <div className="w-12 h-12 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-lg shadow-md">
                                            {member.fullName.charAt(0).toUpperCase()}
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-slate-900 text-lg">{member.fullName}</h3>
                                            <p className="text-xs text-gray-500 flex items-center gap-1"><Mail size={10}/> {member.email}</p>
                                        </div>
                                    </div>
                                    {(currentUserRole === 'Gerencia' || currentUserRole === 'Dueño') && (
                                        <div className="flex gap-1">
                                            <button 
                                                onClick={() => handleOpenMemberModal(member)} 
                                                className="text-blue-600 hover:bg-blue-50 p-2 rounded transition-colors"
                                                title="Editar Miembro"
                                            >
                                                <Edit2 size={16}/>
                                            </button>
                                            <button 
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleDeleteMember(member.id);
                                                }} 
                                                className="text-red-500 hover:bg-red-50 p-2 rounded transition-colors"
                                                title="Eliminar Miembro"
                                            >
                                                <Trash2 size={16}/>
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="mt-4 pt-4 border-t border-gray-100">
                                {member.role === 'Vendedor' ? (
                                    <div className="flex justify-between items-center mb-4">
                                        <div>
                                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Saldo Comisiones</p>
                                            <p className={`text-2xl font-black ${finance.balance > 0 ? 'text-blue-600' : 'text-green-600'}`}>
                                                ${finance.balance.toLocaleString()}
                                            </p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Generado</p>
                                            <p className="text-sm font-bold text-slate-700">${finance.earned.toLocaleString()}</p>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex justify-between items-center mb-4">
                                        <div>
                                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Total Pagado (Hist)</p>
                                            <p className="text-xl font-black text-slate-800">
                                                ${finance.paid.toLocaleString()}
                                            </p>
                                        </div>
                                    </div>
                                )}
                                
                                <button 
                                    onClick={() => {
                                        setViewingMember(member);
                                        setDetailTab('history');
                                    }}
                                    className="w-full bg-slate-900 text-white text-xs py-3 rounded-lg font-bold flex items-center justify-center hover:bg-slate-800 shadow-md transition-all uppercase tracking-wide"
                                >
                                    <Wallet size={14} className="mr-2"/> Ver Cuenta / Pagos
                                </button>
                            </div>
                        </div>
                    )})}
                    {filteredMembers.length === 0 && (
                        <div className="col-span-full py-20 text-center text-gray-400 flex flex-col items-center">
                            <User size={64} className="mb-4 opacity-10"/>
                            <p className="font-medium">No hay miembros registrados en {activeRoleTab} o no coinciden con la búsqueda.</p>
                        </div>
                    )}
                    </div>
                </div>
            </div>
          </div>
      )}

      {showMemberModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-60 backdrop-blur-sm p-4 animate-fadeIn">
           <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
              <div className="bg-slate-900 p-6 flex justify-between items-center text-white">
                 <h3 className="font-bold text-xl">{isEditing ? 'Editar Miembro' : 'Nuevo Miembro'}</h3>
                 <button onClick={() => setShowMemberModal(false)} className="hover:text-gray-300"><X size={24}/></button>
              </div>
              <div className="p-6 overflow-y-auto custom-scrollbar space-y-6">
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                       <label className={labelClass}>Nombre Completo</label>
                       <input className={inputClass} value={formData.fullName} onChange={e => setFormData({...formData, fullName: e.target.value})} placeholder="Ej. Juan Pérez"/>
                    </div>
                    <div>
                       <label className={labelClass}>Rol</label>
                       <select className={inputClass} value={formData.role} onChange={e => setFormData({...formData, role: e.target.value as TeamRole})}>
                         {roles.map(r => <option key={r} value={r}>{r}</option>)}
                       </select>
                    </div>
                    <div>
                       <label className={labelClass}>Email</label>
                       <input className={inputClass} type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} placeholder="email@lienzo.com"/>
                    </div>
                    <div>
                       <label className={labelClass}>Teléfono</label>
                       <input className={inputClass} value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} placeholder="+54 9 ..."/>
                    </div>
                    <div className="md:col-span-2">
                       <label className={labelClass}>Contraseña (Login)</label>
                       <div className="relative">
                           <Lock className="absolute left-3 top-3 text-gray-400" size={16}/>
                           <input type="text" className={`${inputClass} pl-10 bg-blue-50 border-blue-200`} value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})} placeholder="Contraseña..."/>
                       </div>
                    </div>
                 </div>
                 {formData.role === 'Vendedor' && (
                    <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                       <h4 className="font-bold text-slate-900 mb-4 flex items-center gap-2 text-sm uppercase"><Percent size={16}/> Escala Comisional</h4>
                       <div className="space-y-2 mb-4">
                          {formData.commissionScale?.map((tier) => (
                             <div key={tier.id} className="grid grid-cols-4 gap-2 items-center bg-white p-2 rounded border border-gray-200 text-xs">
                                <span className="font-bold">${tier.fromAmount.toLocaleString()}</span>
                                <span className="font-bold">${tier.toAmount.toLocaleString()}</span>
                                <span className="font-bold text-green-600">{tier.percentage}%</span>
                                <button onClick={() => removeCommissionTier(tier.id)} className="text-red-500 hover:bg-red-50 p-1 rounded justify-self-end"><Trash2 size={14}/></button>
                             </div>
                          ))}
                       </div>
                       <div className="grid grid-cols-4 gap-2 items-end pt-2 border-t border-gray-200">
                          <input type="number" placeholder="Min $" className={inputClass} value={newTier.from} onChange={e => setNewTier({...newTier, from: e.target.value})}/>
                          <input type="number" placeholder="Max $" className={inputClass} value={newTier.to} onChange={e => setNewTier({...newTier, to: e.target.value})}/>
                          <input type="number" placeholder="%" className={inputClass} value={newTier.pct} onChange={e => setNewTier({...newTier, pct: e.target.value})}/>
                          <button onClick={addCommissionTier} className="bg-black text-white p-2.5 rounded text-xs font-bold uppercase hover:bg-gray-800">Agregar</button>
                       </div>
                    </div>
                 )}
              </div>
              <div className="p-6 border-t border-gray-100 flex justify-end gap-3 bg-gray-50">
                 <button onClick={() => setShowMemberModal(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-200 rounded-lg text-sm font-bold">Cancelar</button>
                 <button onClick={handleSaveMember} className="px-6 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 text-sm font-bold shadow-md">Guardar</button>
              </div>
           </div>
        </div>
      )}

      {viewingMember && (
          <div className="fixed inset-0 z-[60] bg-gray-100 flex flex-col animate-slideUp">
              <div className="bg-white border-b border-gray-200 p-4 flex justify-between items-center shadow-sm">
                  <div className="flex items-center gap-4">
                      <button onClick={() => setViewingMember(null)} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                          <ArrowDownRight size={24} className="rotate-90"/>
                      </button>
                      <div>
                          <h2 className="text-xl font-bold text-slate-900">{viewingMember.fullName}</h2>
                          <span className="text-xs bg-slate-900 text-white px-2 py-0.5 rounded uppercase font-bold tracking-wide">{viewingMember.role}</span>
                      </div>
                  </div>
                  <div className="flex bg-gray-100 p-1 rounded-lg">
                      <button 
                        onClick={() => setDetailTab('history')}
                        className={`px-4 py-2 rounded-md text-sm font-bold transition-all ${detailTab === 'history' ? 'bg-white shadow text-slate-900' : 'text-gray-500'}`}
                      >
                          Movimientos y Saldo
                      </button>
                      {(currentUserRole === 'Gerencia' || currentUserRole === 'Dueño') && (
                          <>
                            <button 
                                onClick={() => setDetailTab('actions')}
                                className={`px-4 py-2 rounded-md text-sm font-bold transition-all ${detailTab === 'actions' ? 'bg-white shadow text-slate-900' : 'text-gray-500'}`}
                            >
                                {viewingMember.role === 'Vendedor' ? 'Registrar Pago' : 'Registrar Pago'}
                            </button>
                            <button 
                                onClick={() => setDetailTab('audit')}
                                className={`px-4 py-2 rounded-md text-sm font-bold transition-all ${detailTab === 'audit' ? 'bg-white shadow text-slate-900' : 'text-gray-500'}`}
                            >
                                <Activity size={14} className="inline mr-1 mb-0.5"/> Auditoría Actividad
                            </button>
                          </>
                      )}
                  </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 max-w-7xl mx-auto w-full">
                  {(() => {
                      const finance = calculateFinance(viewingMember);
                      
                      // LOGIC FOR HISTORY TABLE (PERIODS)
                      // Only if Vendedor and in History Tab
                      let periodData: any[] = [];
                      if (viewingMember.role === 'Vendedor') {
                          const payments = [...(viewingMember.payments || [])].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
                          // We want to show what sales contributed to each payment
                          // This is approximate logic: sales closed *before* payment date but *after* previous payment date
                          
                          // First, get ALL accepted quotes for this seller
                          const allMySales = db.getQuotes()
                            .filter(q => q.sellerId === viewingMember.email && q.estado === QuoteStatus.ACCEPTED)
                            .sort((a,b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());

                          periodData = payments.map((pay, idx) => {
                              // Find previous payment date
                              const currentPayDate = new Date(pay.date);
                              // Next item in sorted array (descending) is actually the older date
                              const prevPayment = payments[idx + 1]; 
                              const prevPayDate = prevPayment ? new Date(prevPayment.date) : new Date(0); // Epoch if first payment

                              // Filter quotes in this window
                              const quotesInPeriod = allMySales.filter(q => {
                                  const d = new Date(q.fecha);
                                  return d > prevPayDate && d <= currentPayDate;
                              });

                              const periodSalesTotal = quotesInPeriod.reduce((acc, q) => acc + q.total, 0);
                              
                              // Determine Commission % applied at that time (approximate based on current scale)
                              // To be exact, we'd need to store snapshot of commission % on payment. 
                              // For now, we calculate based on the period total vs current scale.
                              let appliedPct = 0;
                              if (viewingMember.commissionScale) {
                                  const sortedTiers = [...viewingMember.commissionScale].sort((a,b) => b.fromAmount - a.fromAmount);
                                  const tier = sortedTiers.find(t => periodSalesTotal >= t.fromAmount);
                                  appliedPct = tier ? tier.percentage : 0;
                              }

                              return {
                                  ...pay,
                                  periodSalesTotal,
                                  appliedPct,
                                  // Money to collect is just the payment amount in this context (what was paid)
                                  // But user asked for "Dinero comisionado a cobrar", implying what SHOULD have been paid?
                                  // Let's show calculated commission for period vs actual payment
                                  calculatedCommission: periodSalesTotal * (appliedPct / 100)
                              };
                          });
                      } else {
                          // Non-sellers just show simple history
                          periodData = [...(viewingMember.payments || [])].slice().reverse();
                      }

                      return (
                          <div className="space-y-8">
                              {/* --- METRICS CARDS --- */}
                              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                                  {viewingMember.role === 'Vendedor' && (
                                      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                                          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Total Comisión Generada</p>
                                          <p className="text-3xl font-black text-slate-900">${finance.earned.toLocaleString()}</p>
                                          <p className="text-xs text-gray-500 mt-2">Acumulado ventas propias</p>
                                      </div>
                                  )}
                                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                                      <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Total Pagado</p>
                                      <p className="text-3xl font-black text-green-600">${finance.paid.toLocaleString()}</p>
                                      <p className="text-xs text-gray-500 mt-2">Liquidaciones cerradas</p>
                                  </div>
                                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200 border-l-4 border-l-orange-400">
                                      <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Total Adelantos</p>
                                      <p className="text-3xl font-black text-orange-500">${finance.advances.toLocaleString()}</p>
                                      <p className="text-xs text-gray-500 mt-2">Pagos anticipados</p>
                                  </div>
                                  {viewingMember.role === 'Vendedor' && (
                                      <div className="bg-slate-900 p-6 rounded-2xl shadow-lg text-white relative overflow-hidden">
                                          <div className="absolute top-0 right-0 p-4 opacity-10"><Wallet size={60}/></div>
                                          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Saldo a Cobrar</p>
                                          <p className="text-4xl font-black text-white">${finance.balance.toLocaleString()}</p>
                                          <p className="text-xs text-gray-400 mt-2">Comisiones - (Pagos + Adelantos)</p>
                                      </div>
                                  )}
                              </div>

                              {/* --- ACTIVITY AUDIT TAB (NEW STATS) --- */}
                              {detailTab === 'audit' && (currentUserRole === 'Gerencia' || currentUserRole === 'Dueño') && (
                                  <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden p-6 animate-fadeIn">
                                      <h3 className="text-lg font-bold text-slate-900 mb-6 uppercase tracking-wide flex items-center gap-2">
                                          <BarChart2 size={20} className="text-blue-600"/> Intensidad de Uso
                                      </h3>
                                      {(() => {
                                          const { dates, dailySummary, hourlySummary, totalClicks, activeHour, activeDate } = getActivityData(viewingMember.email);
                                          return (
                                              <div>
                                                  {/* NEW STATISTICS CARDS */}
                                                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                                                      <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
                                                          <p className="text-xs font-bold text-gray-500 uppercase flex items-center gap-2"><MousePointer size={14}/> Total Acciones</p>
                                                          <p className="text-2xl font-black text-slate-900 mt-1">{totalClicks}</p>
                                                      </div>
                                                      <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
                                                          <p className="text-xs font-bold text-gray-500 uppercase flex items-center gap-2"><Clock size={14}/> Hora Pico</p>
                                                          <p className="text-2xl font-black text-blue-600 mt-1">{activeHour}:00 hs</p>
                                                      </div>
                                                      <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
                                                          <p className="text-xs font-bold text-gray-500 uppercase flex items-center gap-2"><Calendar size={14}/> Día Más Activo</p>
                                                          <p className="text-xl font-black text-purple-600 mt-1 truncate">{activeDate}</p>
                                                      </div>
                                                  </div>

                                                  {dates.length > 0 ? (
                                                      <div className="space-y-6">
                                                          {dates.slice(0, 14).map(dateStr => (
                                                              <div key={dateStr} className="border-b border-gray-100 pb-4 last:border-0">
                                                                  <div className="flex justify-between items-end mb-2">
                                                                      <h4 className="font-bold text-sm text-slate-800 uppercase">
                                                                          {new Date(dateStr).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}
                                                                      </h4>
                                                                      <span className="text-xs font-bold bg-gray-100 text-gray-600 px-2 py-1 rounded">
                                                                          Total: {dailySummary[dateStr]} acciones
                                                                      </span>
                                                                  </div>
                                                                  {/* Heatmap Bar */}
                                                                  <div className="flex gap-1 h-8">
                                                                      {Array.from({length: 24}).map((_, hour) => {
                                                                          const count = hourlySummary[`${dateStr} ${hour}`] || 0;
                                                                          const opacity = count > 0 ? Math.min(count / 60, 1) : 0.05; // Cap at 60 clicks/hr for visualization
                                                                          
                                                                          return (
                                                                              <div 
                                                                                key={hour} 
                                                                                className={`flex-1 rounded-sm relative group cursor-help ${count > 0 ? 'bg-blue-600' : 'bg-gray-200'}`}
                                                                                style={{ opacity: count > 0 ? Math.max(0.2, opacity) : 0.2 }}
                                                                              >
                                                                                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 bg-black text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 whitespace-nowrap z-10 pointer-events-none">
                                                                                      {hour}:00 - {count} clicks
                                                                                  </div>
                                                                              </div>
                                                                          );
                                                                      })}
                                                                  </div>
                                                                  <div className="flex justify-between text-[9px] text-gray-400 mt-1 uppercase font-bold">
                                                                      <span>00:00</span>
                                                                      <span>12:00</span>
                                                                      <span>23:00</span>
                                                                  </div>
                                                              </div>
                                                          ))}
                                                      </div>
                                                  ) : (
                                                      <div className="p-8 text-center text-gray-400 bg-gray-50 rounded-xl">
                                                          <Activity size={32} className="mx-auto mb-2 opacity-20"/>
                                                          Sin actividad registrada recientemente.
                                                      </div>
                                                  )}
                                              </div>
                                          );
                                      })()}
                                  </div>
                              )}

                              {detailTab === 'actions' && (currentUserRole === 'Gerencia' || currentUserRole === 'Dueño') && (
                                  <div className="bg-white p-8 rounded-2xl border border-gray-200 shadow-sm max-w-2xl mx-auto animate-fadeIn">
                                      <h3 className="text-lg font-bold text-slate-900 mb-6 uppercase tracking-wide">
                                          {editingTxId ? 'Editar Transacción' : 'Nueva Transacción'}
                                      </h3>
                                      
                                      <div className="flex gap-4 mb-6">
                                          <button 
                                            onClick={() => setTransactionType('payment')}
                                            className={`flex-1 py-4 rounded-xl border-2 font-bold uppercase tracking-wide transition-all ${transactionType === 'payment' ? 'border-green-600 bg-green-50 text-green-700' : 'border-gray-200 text-gray-400 hover:border-gray-300'}`}
                                          >
                                              {viewingMember.role === 'Vendedor' ? 'Pagar Comisión' : 'Pagar Sueldo'}
                                          </button>
                                          <button 
                                            onClick={() => setTransactionType('advance')}
                                            className={`flex-1 py-4 rounded-xl border-2 font-bold uppercase tracking-wide transition-all ${transactionType === 'advance' ? 'border-orange-500 bg-orange-50 text-orange-700' : 'border-gray-200 text-gray-400 hover:border-gray-300'}`}
                                          >
                                              Dar Adelanto
                                          </button>
                                      </div>

                                      <div className="space-y-4">
                                          <div>
                                              <label className={labelClass}>Monto ($)</label>
                                              <div className="relative">
                                                  <DollarSign className="absolute left-3 top-3 text-gray-400" size={18}/>
                                                  <input 
                                                    type="number" 
                                                    className={`${inputClass} pl-10 text-lg`} 
                                                    placeholder="0.00" 
                                                    value={transactionAmount}
                                                    onChange={e => setTransactionAmount(e.target.value)}
                                                    autoFocus
                                                  />
                                              </div>
                                          </div>
                                          <div>
                                              <label className={labelClass}>Nota / Concepto</label>
                                              <input 
                                                type="text" 
                                                className={inputClass} 
                                                placeholder={transactionType === 'advance' ? "Ej. Adelanto sem. 1" : "Ej. Liquidación Enero"} 
                                                value={transactionNote}
                                                onChange={e => setTransactionNote(e.target.value)}
                                              />
                                          </div>
                                          <button 
                                            onClick={handleRegisterTransaction}
                                            className={`w-full py-4 rounded-xl text-white font-bold uppercase tracking-wide shadow-lg transition-all transform hover:scale-[1.02] ${transactionType === 'advance' ? 'bg-orange-600 hover:bg-orange-700' : 'bg-green-600 hover:bg-green-700'}`}
                                          >
                                              {editingTxId ? 'Actualizar Movimiento' : 'Confirmar e Impactar en Caja'}
                                          </button>
                                          {!editingTxId && (
                                              <p className="text-center text-xs text-gray-400">Esta acción genera automáticamente un registro en Gastos Operativos.</p>
                                          )}
                                      </div>
                                  </div>
                              )}

                              {detailTab === 'history' && (
                                  <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                                      <div className="p-4 bg-gray-50 border-b border-gray-200 font-bold text-gray-500 uppercase text-xs">
                                          Detalle de Movimientos (Pagos y Adelantos)
                                      </div>
                                      <table className="w-full text-sm text-left">
                                          <thead className="bg-white text-slate-900 border-b border-gray-100">
                                              <tr>
                                                  <th className="p-4 font-bold">Fecha</th>
                                                  <th className="p-4 font-bold text-center">Tipo</th>
                                                  <th className="p-4 font-bold">Detalle</th>
                                                  
                                                  {/* NEW COLUMNS FOR SELLER VIEW */}
                                                  {viewingMember.role === 'Vendedor' && (
                                                      <>
                                                        <th className="p-4 font-bold text-right text-gray-600">Ventas Periodo</th>
                                                        <th className="p-4 font-bold text-center text-gray-600">% Com</th>
                                                        <th className="p-4 font-bold text-right text-gray-600">Calculado</th>
                                                      </>
                                                  )}

                                                  <th className="p-4 font-bold text-right">Monto Cobrado</th>
                                                  <th className="p-4 text-center">Acciones</th>
                                              </tr>
                                          </thead>
                                          <tbody className="divide-y divide-gray-100">
                                              {periodData.map((p: any, idx: number) => (
                                                  <tr key={idx} className="hover:bg-gray-50">
                                                      <td className="p-4 text-gray-500">{formatDateDisplay(p.date)}</td>
                                                      <td className="p-4 text-center">
                                                          <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                                                              p.type === 'advance' ? 'bg-orange-100 text-orange-700' : 'bg-green-100 text-green-700'
                                                          }`}>
                                                              {p.type === 'advance' ? 'Adelanto' : 'Pago'}
                                                          </span>
                                                      </td>
                                                      <td className="p-4 text-gray-800">{p.note}</td>
                                                      
                                                      {/* NEW CELLS FOR SELLER VIEW */}
                                                      {viewingMember.role === 'Vendedor' && (
                                                          <>
                                                            <td className="p-4 text-right text-gray-500">
                                                                {p.type === 'payment' ? `$${p.periodSalesTotal?.toLocaleString()}` : '-'}
                                                            </td>
                                                            <td className="p-4 text-center text-gray-500">
                                                                {p.type === 'payment' ? `${p.appliedPct}%` : '-'}
                                                            </td>
                                                            <td className="p-4 text-right text-gray-500">
                                                                {p.type === 'payment' ? `$${p.calculatedCommission?.toLocaleString()}` : '-'}
                                                            </td>
                                                          </>
                                                      )}

                                                      <td className={`p-4 text-right font-bold ${p.type === 'advance' ? 'text-orange-600' : 'text-green-600'}`}>
                                                          -${p.amount.toLocaleString()}
                                                      </td>
                                                      <td className="p-4 text-center">
                                                          {(currentUserRole === 'Gerencia' || currentUserRole === 'Dueño') && (
                                                              <div className="flex justify-center gap-1">
                                                                  <button 
                                                                    onClick={() => handleEditTransaction(p)}
                                                                    className="text-blue-600 hover:bg-blue-50 p-2 rounded transition-colors"
                                                                    title="Editar Monto"
                                                                  >
                                                                      <Edit2 size={16}/>
                                                                  </button>
                                                                  <button 
                                                                    onClick={() => handleDeleteTransaction(p.id)}
                                                                    className="text-gray-300 hover:text-red-500 hover:bg-red-50 p-2 rounded transition-colors"
                                                                    title="Cancelar / Eliminar Movimiento"
                                                                  >
                                                                      <Trash2 size={16}/>
                                                                  </button>
                                                              </div>
                                                          )}
                                                      </td>
                                                  </tr>
                                              ))}
                                              {(!viewingMember.payments || viewingMember.payments.length === 0) && (
                                                  <tr><td colSpan={viewingMember.role === 'Vendedor' ? 9 : 6} className="p-8 text-center text-gray-400">Sin movimientos registrados.</td></tr>
                                              )}
                                          </tbody>
                                      </table>
                                  </div>
                              )}
                          </div>
                      );
                  })()}
              </div>
          </div>
      )}
    </div>
  );
};

export default TeamManager;
