
import React, { useState, useMemo, useEffect } from 'react';
import { db } from '../services/db';
import { Quote, QuoteStatus, ProductionStatus, Client, ClientNote } from '../types';
import { Search, FileText, Download, Trash2, Filter, ExternalLink, Pencil, AlertTriangle, CheckCircle2, Lock, MailCheck, Truck, Package, Box, LayoutGrid, List as ListIcon, MessageCircle, Clock, DollarSign } from 'lucide-react';
import { generateQuotePDF } from '../services/pdfGenerator';
import { auth } from '../services/auth';
import { notificationService } from '../services/notifications';
import { calculateQuoteProfitability } from '../services/costs';

interface QuoteListProps {
  onNavigateToClient?: (id: number) => void;
  onEditQuote?: (quote: Quote) => void;
}

const QuoteList: React.FC<QuoteListProps> = ({ onNavigateToClient, onEditQuote }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<QuoteStatus | 'All'>('All');
  const [viewMode, setViewMode] = useState<'list' | 'board'>('list'); // NEW: View Toggle
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [quoteToDelete, setQuoteToDelete] = useState<number | null>(null);

  // Load quotes on mount
  useEffect(() => {
      setQuotes(db.getQuotes());
  }, []);

  const clients = useMemo(() => db.getClients(), []);
  const currentUser = auth.getUser();
  const userRole = auth.getCurrentRole();
  const canDelete = userRole === 'Gerencia' || userRole === 'Dueño';
  
  // Logic to determine if user can edit a specific quote
  const canEditQuote = (quote: Quote) => {
      if (['Gerencia', 'Dueño', 'Administrativo'].includes(userRole)) return true;
      if (quote.estado === QuoteStatus.ACCEPTED) return false;
      return quote.sellerId === currentUser?.email;
  };

  const refreshQuotes = () => {
    setQuotes([...db.getQuotes()]); 
  };

  const getClientById = (id: number) => clients.find(c => c.id === id);

  const getClientName = (id: number) => {
    const client = getClientById(id);
    return client ? `${client.nombre} ${client.apellido}` : 'Desconocido';
  };

  const filteredQuotes = quotes.filter(q => {
    // 1. Seller Restriction (View only own quotes)
    if (userRole === 'Vendedor') {
        if (q.sellerId !== currentUser?.email) {
            return false; 
        }
    }
    
    const matchesSearch = getClientName(q.clientId).toLowerCase().includes(searchTerm.toLowerCase()) || 
                          q.id.toString().includes(searchTerm);
    // Only apply status filter in List Mode. Board mode shows all columns.
    const matchesStatus = viewMode === 'board' ? true : (statusFilter === 'All' || q.estado === statusFilter);
    
    return matchesSearch && matchesStatus;
  }).sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

  const handleDeleteClick = (id: number) => {
    setQuoteToDelete(id);
  };

  const confirmDelete = () => {
    if (quoteToDelete !== null) {
      db.deleteQuote(quoteToDelete);
      setQuoteToDelete(null);
      refreshQuotes();
    }
  };

  const handleDownload = (quote: Quote) => {
    const client = clients.find(c => c.id === quote.clientId);
    if (client) {
      generateQuotePDF(quote, client);
      
      const userName = currentUser?.username || 'Sistema';
      const newNote: ClientNote = {
          id: Date.now().toString(),
          date: new Date().toISOString(),
          text: `Descarga de Presupuesto PDF (Cotización #${quote.id}).`,
          author: userName,
          isSystem: true
      };
      
      const updatedClient = { ...client, notas: [...(client.notas || []), newNote] };
      db.updateClient(updatedClient);
      
    } else {
      const dummyClient = { 
         id: 0, nombre: 'Cliente', apellido: 'Eliminado', 
         email: '', dni: '', direccion: '', telefono: '', localidad: '', createdAt: '', notas: [] 
      };
      generateQuotePDF(quote, dummyClient);
    }
  };

  const handleStatusChange = (quote: Quote, newStatus: QuoteStatus) => {
    const updatedQuote = { ...quote, estado: newStatus };

    if (newStatus === QuoteStatus.ACCEPTED) {
         try {
             const costRefs = db.getCostReferences();
             const calc = calculateQuoteProfitability(
                updatedQuote.items, 
                updatedQuote.descuentoGlobal, 
                updatedQuote.costoEnvio, 
                updatedQuote.freeShipping || false, 
                costRefs
             );
             updatedQuote.netProfit = calc.netProfit;
             updatedQuote.profitMargin = calc.profitMargin;
             updatedQuote.estimatedCost = calc.totalCost;
         } catch (error) {
             console.warn("No se pudo calcular rentabilidad histórica:", error);
         }
    }

    db.saveQuote(updatedQuote);
    setQuotes(prev => prev.map(q => q.id === quote.id ? updatedQuote : q));

    if (newStatus === QuoteStatus.ACCEPTED) {
        setTimeout(() => {
            notificationService.notifySale(updatedQuote, currentUser?.username || 'Vendedor');
        }, 50);
    }
  };

  const handleWhatsAppClick = (quote: Quote) => {
      const client = getClientById(quote.clientId);
      if (client && client.telefono) {
          const number = client.telefono.replace(/\D/g, '');
          const message = `Hola ${client.nombre}, te adjunto el presupuesto #${quote.id} que preparamos. ¿Pudiste revisarlo? Quedo atento a tus dudas.`;
          window.open(`https://wa.me/${number}?text=${encodeURIComponent(message)}`, '_blank');
      } else {
          alert("El cliente no tiene teléfono registrado.");
      }
  };

  const handleNavigate = (quote: Quote) => {
      if (quote.clientId === 0 && onEditQuote) {
          // If unknown client, assume edit mode to fix/finish data
          onEditQuote(quote);
      } else if (onNavigateToClient) {
          onNavigateToClient(quote.clientId);
      }
  };

  const getProductionStatusBadge = (status: ProductionStatus) => {
      switch(status) {
          case ProductionStatus.QUEUED: return <span className="bg-gray-100 text-gray-600 border border-gray-200 text-[9px] font-bold px-2 py-0.5 rounded-full flex items-center w-fit"><Box size={10} className="mr-1"/> EN COLA</span>;
          case ProductionStatus.IN_PROGRESS: return <span className="bg-blue-100 text-blue-700 border border-blue-200 text-[9px] font-bold px-2 py-0.5 rounded-full flex items-center w-fit"><Box size={10} className="mr-1"/> EN TALLER</span>;
          case ProductionStatus.PACKED: return <span className="bg-purple-100 text-purple-700 border border-purple-200 text-[9px] font-bold px-2 py-0.5 rounded-full flex items-center w-fit"><Package size={10} className="mr-1"/> EMBALADO</span>;
          case ProductionStatus.READY_DISPATCH: return <span className="bg-orange-100 text-orange-700 border border-orange-200 text-[9px] font-bold px-2 py-0.5 rounded-full flex items-center w-fit"><CheckCircle2 size={10} className="mr-1"/> LISTO</span>;
          case ProductionStatus.DISPATCHED: return <span className="bg-indigo-100 text-indigo-700 border border-indigo-200 text-[9px] font-bold px-2 py-0.5 rounded-full flex items-center w-fit"><Truck size={10} className="mr-1"/> EN VIAJE</span>;
          case ProductionStatus.DELIVERED: return <span className="bg-green-100 text-green-700 border border-green-200 text-[9px] font-bold px-2 py-0.5 rounded-full flex items-center w-fit"><CheckCircle2 size={10} className="mr-1"/> ENTREGADO</span>;
          default: return null;
      }
  };

  // --- KANBAN BOARD RENDER ---
  const renderBoard = () => {
      const columns = [
          { id: QuoteStatus.PENDING, label: 'Pendiente', color: 'border-yellow-400 bg-yellow-50', icon: Clock, textColor: 'text-yellow-700' },
          { id: QuoteStatus.SENT, label: 'Enviada', color: 'border-blue-400 bg-blue-50', icon: MailCheck, textColor: 'text-blue-700' },
          { id: QuoteStatus.ACCEPTED, label: 'Ganada / Cerrada', color: 'border-green-500 bg-green-50', icon: CheckCircle2, textColor: 'text-green-700' },
          { id: QuoteStatus.REJECTED, label: 'Perdida', color: 'border-red-400 bg-red-50', icon: AlertTriangle, textColor: 'text-red-700' },
      ];

      return (
          <div className="flex h-full gap-4 overflow-x-auto pb-4 custom-scrollbar px-1">
              {columns.map(col => {
                  const colQuotes = filteredQuotes.filter(q => q.estado === col.id);
                  const totalAmount = colQuotes.reduce((sum, q) => sum + q.total, 0);
                  const Icon = col.icon;

                  return (
                      <div key={col.id} className="min-w-[300px] w-[300px] flex flex-col h-full rounded-2xl bg-gray-50 border border-gray-200 shadow-inner">
                          {/* Col Header */}
                          <div className={`p-4 rounded-t-2xl border-b border-gray-200 bg-white sticky top-0 z-10 shadow-sm border-t-4 ${col.color.split(' ')[0]}`}>
                              <div className="flex justify-between items-center mb-1">
                                  <h3 className={`font-black text-sm uppercase flex items-center gap-2 ${col.textColor}`}>
                                      <Icon size={16}/> {col.label}
                                  </h3>
                                  <span className="bg-gray-100 text-gray-600 text-xs font-bold px-2 py-0.5 rounded-full">{colQuotes.length}</span>
                              </div>
                              <p className="text-xl font-black text-slate-900">${totalAmount.toLocaleString()}</p>
                          </div>

                          {/* Col Body */}
                          <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
                              {colQuotes.map(quote => {
                                  const client = getClientById(quote.clientId);
                                  const canUserEdit = canEditQuote(quote);
                                  
                                  // Days since creation
                                  const daysDiff = Math.floor((Date.now() - new Date(quote.fecha).getTime()) / (1000 * 60 * 60 * 24));
                                  const isStale = (col.id === QuoteStatus.PENDING || col.id === QuoteStatus.SENT) && daysDiff > 5;

                                  return (
                                      <div key={quote.id} className={`bg-white p-4 rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-all group relative ${isStale ? 'border-l-4 border-l-red-400' : ''}`}>
                                          <div className="flex justify-between items-start mb-2">
                                              <span className="text-xs font-bold text-gray-400">#{quote.id}</span>
                                              <span className="text-[10px] text-gray-500">{new Date(quote.fecha).toLocaleDateString()}</span>
                                          </div>
                                          
                                          <div className="mb-3">
                                              <h4 
                                                className="font-bold text-slate-900 text-sm cursor-pointer hover:text-blue-600"
                                                onClick={() => handleNavigate(quote)}
                                              >
                                                  {client ? `${client.nombre} ${client.apellido}` : 'Cliente Desconocido'}
                                              </h4>
                                              <p className="text-xs text-gray-500 mt-0.5">{quote.items.length} items • {quote.items.reduce((a,b) => a+b.cantidad, 0)} u.</p>
                                          </div>

                                          <div className="flex justify-between items-end border-t border-gray-100 pt-3">
                                              <span className="font-black text-slate-900 text-lg">${quote.total.toLocaleString()}</p>
                                              
                                              {/* Quick Actions */}
                                              <div className="flex gap-1 opacity-100 transition-opacity">
                                                  {client?.telefono && (
                                                      <button 
                                                        onClick={(e) => { e.stopPropagation(); handleWhatsAppClick(quote); }}
                                                        className="p-1.5 text-green-600 bg-green-50 hover:bg-green-100 rounded-lg transition-colors"
                                                        title="Contactar por WhatsApp"
                                                      >
                                                          <MessageCircle size={14}/>
                                                      </button>
                                                  )}
                                                  {canUserEdit && (
                                                      <button 
                                                        onClick={() => onEditQuote && onEditQuote(quote)} 
                                                        className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                                                        title="Editar"
                                                      >
                                                          <Pencil size={14}/>
                                                      </button>
                                                  )}
                                              </div>
                                          </div>

                                          {/* Simplified Status Mover */}
                                          {col.id !== QuoteStatus.ACCEPTED && col.id !== QuoteStatus.REJECTED && (
                                              <div className="mt-3 flex gap-1">
                                                  <button 
                                                    onClick={() => handleStatusChange(quote, QuoteStatus.ACCEPTED)}
                                                    className="flex-1 bg-gray-50 hover:bg-green-100 text-gray-400 hover:text-green-700 text-[9px] font-bold py-1.5 rounded border border-gray-200 hover:border-green-300 transition-colors uppercase"
                                                  >
                                                      Ganar
                                                  </button>
                                                  <button 
                                                    onClick={() => handleStatusChange(quote, QuoteStatus.REJECTED)}
                                                    className="flex-1 bg-gray-50 hover:bg-red-100 text-gray-400 hover:text-red-700 text-[9px] font-bold py-1.5 rounded border border-gray-200 hover:border-red-300 transition-colors uppercase"
                                                  >
                                                      Perder
                                                  </button>
                                              </div>
                                          )}
                                          
                                          {/* Production Status for Accepted */}
                                          {col.id === QuoteStatus.ACCEPTED && quote.productionStatus && (
                                              <div className="mt-3">
                                                  {getProductionStatusBadge(quote.productionStatus)}
                                              </div>
                                          )}
                                      </div>
                                  );
                              })}
                              {colQuotes.length === 0 && (
                                  <div className="h-20 border-2 border-dashed border-gray-200 rounded-xl flex items-center justify-center text-gray-300 text-xs font-bold uppercase">
                                      Vacío
                                  </div>
                              )}
                          </div>
                      </div>
                  );
              })}
          </div>
      );
  };

  return (
    <div className="space-y-6 relative h-full flex flex-col">
      {/* Filters & Controls */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex flex-col md:flex-row gap-4 items-center justify-between shrink-0">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
          <input 
            className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
            placeholder="Buscar por cliente o ID..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
        
        <div className="flex items-center gap-3 w-full md:w-auto">
          {/* View Toggle */}
          <div className="flex bg-gray-100 p-1 rounded-lg">
              <button 
                onClick={() => setViewMode('list')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-2 transition-all ${viewMode === 'list' ? 'bg-white shadow text-slate-900' : 'text-gray-500 hover:text-gray-900'}`}
              >
                  <ListIcon size={14}/> Lista
              </button>
              <button 
                onClick={() => setViewMode('board')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-2 transition-all ${viewMode === 'board' ? 'bg-white shadow text-slate-900' : 'text-gray-500 hover:text-gray-900'}`}
              >
                  <LayoutGrid size={14}/> Tablero (Pipeline)
              </button>
          </div>

          {viewMode === 'list' && (
              <div className="flex items-center space-x-2 overflow-x-auto">
                <Filter size={18} className="text-gray-400" />
                {['All', QuoteStatus.PENDING, QuoteStatus.SENT, QuoteStatus.ACCEPTED, QuoteStatus.REJECTED].map((status) => (
                    <button
                    key={status}
                    onClick={() => setStatusFilter(status as any)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors border ${
                        statusFilter === status 
                        ? 'bg-slate-900 text-white border-slate-900' 
                        : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
                    }`}
                    >
                    {status === 'All' ? 'Todos' : status}
                    </button>
                ))}
              </div>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
          {viewMode === 'board' ? (
              renderBoard()
          ) : (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden h-full flex flex-col">
                <div className="overflow-auto flex-1">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-gray-50 text-gray-600 font-medium border-b border-gray-200 sticky top-0 z-10">
                      <tr>
                        <th className="p-4">ID</th>
                        <th className="p-4">Fecha</th>
                        <th className="p-4">Cliente</th>
                        <th className="p-4">Items</th>
                        <th className="p-4">Total</th>
                        <th className="p-4">Estado</th>
                        <th className="p-4 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredQuotes.map((quote) => {
                        const canUserEdit = canEditQuote(quote);
                        return (
                        <tr key={quote.id} className={`hover:bg-slate-50 transition-colors ${quote.estado === QuoteStatus.ACCEPTED ? 'bg-green-50/30' : ''}`}>
                          <td className="p-4 font-medium text-gray-900">#{quote.id}</td>
                          <td className="p-4 text-gray-500">{new Date(quote.fecha).toLocaleDateString()}</td>
                          <td className="p-4 font-medium text-blue-600">
                            <button 
                              onClick={() => handleNavigate(quote)}
                              className="hover:underline flex items-center gap-1"
                            >
                              {getClientName(quote.clientId)}
                              <ExternalLink size={12} />
                            </button>
                          </td>
                          <td className="p-4 text-gray-500">{quote.items.reduce((a,b) => a + b.cantidad, 0)} u.</td>
                          <td className="p-4 font-bold text-gray-900">${quote.total.toLocaleString()}</td>
                          <td className="p-4">
                            <div className="flex flex-col gap-1">
                                <div className="relative">
                                    <select 
                                    value={quote.estado}
                                    onChange={(e) => handleStatusChange(quote, e.target.value as QuoteStatus)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border-none focus:ring-2 focus:ring-blue-500 cursor-pointer outline-none transition-all shadow-sm appearance-none pr-8 w-full ${
                                        quote.estado === QuoteStatus.ACCEPTED ? 'bg-green-100 text-green-800 ring-1 ring-green-200' :
                                        quote.estado === QuoteStatus.PENDING ? 'bg-yellow-100 text-yellow-800 ring-1 ring-yellow-200' :
                                        quote.estado === QuoteStatus.REJECTED ? 'bg-red-100 text-red-800 ring-1 ring-red-200' :
                                        'bg-blue-100 text-blue-800 ring-1 ring-blue-200'
                                    }`}
                                    >
                                    {Object.values(QuoteStatus).map(s => (
                                        <option key={s} value={s}>{s}</option>
                                    ))}
                                    </select>
                                </div>
                                {quote.estado === QuoteStatus.ACCEPTED && quote.productionStatus && (
                                    <div className="mt-1">
                                        {getProductionStatusBadge(quote.productionStatus)}
                                    </div>
                                )}
                            </div>
                          </td>
                          <td className="p-4">
                            <div className="flex justify-end space-x-2">
                               {/* WhatsApp Quick Action */}
                               <button 
                                    onClick={() => handleWhatsAppClick(quote)} 
                                    className="p-1.5 text-green-600 bg-white border border-transparent hover:border-green-200 hover:shadow-sm rounded transition-all"
                                    title="WhatsApp"
                               >
                                   <MessageCircle size={16}/>
                               </button>

                               {canUserEdit && (
                                   <button 
                                    onClick={() => onEditQuote && onEditQuote(quote)}
                                    className="p-1.5 rounded border border-transparent transition-all text-orange-600 hover:bg-white hover:border-gray-200 hover:shadow-sm"
                                    title="Editar Presupuesto"
                                  >
                                    <Pencil size={16} />
                                  </button>
                               )}
                              <button 
                                onClick={() => handleDownload(quote)}
                                className="p-1.5 hover:bg-white text-blue-600 rounded border border-transparent hover:border-gray-200 hover:shadow-sm transition-all" 
                                title="Descargar PDF"
                              >
                                <Download size={16} />
                              </button>
                              
                              {canDelete && (
                                  <button 
                                    onClick={() => handleDeleteClick(quote.id)}
                                    className="p-1.5 hover:bg-white text-red-500 rounded border border-transparent hover:border-red-200 hover:shadow-sm transition-all"
                                    title="Eliminar"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )})}
                      {filteredQuotes.length === 0 && (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-gray-400">
                            <FileText size={48} className="mx-auto mb-2 opacity-20" />
                            {userRole === 'Vendedor' ? 'No tienes cotizaciones registradas.' : 'No se encontraron cotizaciones.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
          )}
      </div>

      {/* DELETE MODAL */}
      {quoteToDelete !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 animate-scaleIn">
             <div className="flex justify-center mb-4 text-red-500">
               <div className="bg-red-100 p-3 rounded-full">
                 <AlertTriangle size={32} />
               </div>
             </div>
             <h3 className="text-lg font-bold text-center text-gray-900 mb-2">¿Eliminar Cotización?</h3>
             <p className="text-center text-sm text-gray-600 mb-6">
               Estás a punto de eliminar la cotización <span className="font-bold">#{quoteToDelete}</span>.
               <br/>Esta acción no se puede deshacer.
             </p>
             <div className="flex gap-3">
               <button 
                 onClick={() => setQuoteToDelete(null)}
                 className="flex-1 py-2 px-3 rounded-lg border border-gray-300 text-gray-700 font-bold hover:bg-gray-50 text-sm"
               >
                 Cancelar
               </button>
               <button 
                 onClick={confirmDelete}
                 className="flex-1 py-2 px-3 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700 shadow-md text-sm"
               >
                 Sí, Eliminar
               </button>
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default QuoteList;
