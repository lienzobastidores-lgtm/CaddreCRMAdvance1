
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { db } from '../services/db';
import { Client, Quote, Task, QuoteStatus, Notification, TeamMember, ClientNote } from '../types';
import { Search, MapPin, Phone, Mail, Trash2, CreditCard, Edit, Save, X, Star, Plus, Download, FileText, Eye, Package, CalendarCheck, Clock, CheckCircle2, ArrowRight, ArrowLeft, History, StickyNote, Pencil, Lock, Globe, AtSign, Zap, Briefcase } from 'lucide-react';
import LocationAutocomplete from './LocationAutocomplete';
import { exportToCSV } from '../services/exportUtils';
import { generateClientReport, generateOrderCommandPDF } from '../services/pdfGenerator';
import { auth } from '../services/auth';
import { notificationService } from '../services/notifications';

interface ClientListProps {
  initialClientId?: number | null;
  onEditQuote?: (quote: Quote) => void;
  onCreateQuote?: (client: Client) => void;
  onClearSelection?: () => void; // NEW PROP
}

type ClientViewMode = 'my_clients' | 'all_clients';

const ClientList: React.FC<ClientListProps> = ({ initialClientId, onEditQuote, onCreateQuote, onClearSelection }) => {
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [noteText, setNoteText] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [showFollowUpOnly, setShowFollowUpOnly] = useState(false);
  
  // Default to ALL for admins, MY for sellers
  const user = auth.getUser();
  const userRole = auth.getCurrentRole();
  const [viewMode, setViewMode] = useState<ClientViewMode>(userRole === 'Vendedor' ? 'my_clients' : 'all_clients');
  
  const canDelete = userRole === 'Gerencia' || userRole === 'Dueño';
  const canReassign = userRole === 'Gerencia' || userRole === 'Dueño';

  // Mention State
  const [showMentionList, setShowMentionList] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const noteInputRef = useRef<HTMLInputElement>(null);

  // Editing State
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<Client | null>(null);

  // Task Form State
  const [taskForm, setTaskForm] = useState({ title: '', startDate: '', endDate: '' });
  const [showTaskForm, setShowTaskForm] = useState(false);

  // Modal States
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [viewingQuote, setViewingQuote] = useState<Quote | null>(null);

  const clients = db.getClients();
  const quotes = db.getQuotes();
  const teamMembers = useMemo(() => db.getTeamMembers(), []);

  useEffect(() => {
    if (initialClientId) {
      const target = clients.find(c => c.id === initialClientId);
      if (target) {
        setSelectedClient(target);
        setEditForm(target);
      }
    }
  }, [initialClientId, clients]);

  const addSystemNote = (client: Client, text: string) => {
      const currentUser = auth.getUser();
      const userName = currentUser?.username || 'Sistema';
      
      const newNote: ClientNote = {
          id: Date.now().toString(),
          date: new Date().toISOString(),
          text: text,
          author: userName,
          isSystem: true
      };
      
      const updatedClient = { ...client, notas: [...(client.notas || []), newNote] };
      db.updateClient(updatedClient);
      
      // Update local state if this client is selected
      if (selectedClient && selectedClient.id === client.id) {
          setSelectedClient(updatedClient);
      }
      setRefresh(prev => prev + 1);
  };

  const isClientNeedingFollowUp = (client: Client) => {
      const clientQuotes = quotes.filter(q => q.clientId === client.id);
      if (clientQuotes.length === 0) return false;
      const lastQuote = clientQuotes.sort((a,b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())[0];
      if (lastQuote.estado === QuoteStatus.REJECTED || lastQuote.estado === QuoteStatus.ACCEPTED) return false;
      const diffTime = Math.abs(new Date().getTime() - new Date(lastQuote.fecha).getTime());
      const diffHours = Math.ceil(diffTime / (1000 * 60 * 60)); 
      return diffHours > 48;
  };

  const filteredClients = useMemo(() => {
    let result = clients;

    // 1. Text Filter
    if (searchTerm) {
        const lowerTerm = searchTerm.toLowerCase();
        result = result.filter(c => 
            c.nombre.toLowerCase().includes(lowerTerm) || 
            c.apellido.toLowerCase().includes(lowerTerm) ||
            (c.email && c.email.toLowerCase().includes(lowerTerm))
        );
    }

    // 2. View Mode Filter (Only for Sellers)
    if (userRole === 'Vendedor') {
        if (viewMode === 'my_clients') {
            result = result.filter(c => c.sellerId === user?.email);
        }
        // If 'all_clients', sellers can see all
    }

    // 3. Follow Up Filter
    if (showFollowUpOnly) {
        result = result.filter(c => isClientNeedingFollowUp(c));
    }
    
    return result;
  }, [clients, searchTerm, refresh, showFollowUpOnly, viewMode, userRole]);

  // Re-declare variables for render scope
  const clientQuotes = useMemo(() => {
    if (!selectedClient) return [];
    return quotes.filter(q => q.clientId === selectedClient.id).sort((a,b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
  }, [selectedClient, quotes, refresh]);

  const isOwner = selectedClient?.sellerId === user?.email;
  const canEditClient = userRole !== 'Vendedor' || isOwner;

  const handleSelectClient = (client: Client) => {
    setSelectedClient(client);
    setEditForm(client);
    setIsEditing(false); 
    setShowTaskForm(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToList = () => {
      setSelectedClient(null);
      setEditForm(null);
      if (onClearSelection) {
          onClearSelection();
      }
  };

  // ... (Rest of the component logic remains unchanged)

  // --- MENTION LOGIC ---
  const handleNoteChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value;
      setNoteText(val);
      const lastWord = val.split(' ').pop();
      if (lastWord && lastWord.startsWith('@')) {
          setShowMentionList(true);
          setMentionQuery(lastWord.substring(1).toLowerCase());
      } else {
          setShowMentionList(false);
      }
  };

  const insertMention = (mentionTag: string) => {
      const words = noteText.split(' ');
      words.pop();
      const newText = [...words, mentionTag].join(' ') + ' ';
      setNoteText(newText);
      setShowMentionList(false);
      noteInputRef.current?.focus();
  };

  const suggestionList = useMemo(() => {
      const fixedRoles = [
          { label: 'Gerencia (Dueños)', tag: '@Gerencia' },
          { label: 'Administración (Pagos)', tag: '@Admin' },
          { label: 'Logística', tag: '@Logistica' }
      ];
      const memberSuggestions = teamMembers.map(m => ({
          label: m.fullName, tag: `@${m.fullName.split(' ')[0]}`
      }));
      const all = [...fixedRoles, ...memberSuggestions];
      if (!mentionQuery) return all;
      return all.filter(item => item.label.toLowerCase().includes(mentionQuery) || item.tag.toLowerCase().includes(mentionQuery));
  }, [teamMembers, mentionQuery]);

  const handleAddNote = () => {
    if (!selectedClient || !noteText.trim()) return;
    const senderName = user?.username || 'Usuario';
    
    if (noteText.includes('@')) {
        notificationService.notifyMention(senderName, noteText, selectedClient, `/client/${selectedClient.id}`);
    }

    const updatedClient = { ...selectedClient };
    updatedClient.notas.push({
      id: Date.now().toString(),
      date: new Date().toISOString(),
      text: noteText,
      author: senderName
    });
    db.saveClient(updatedClient);
    setSelectedClient(updatedClient);
    setNoteText('');
    setShowMentionList(false);
    setRefresh(prev => prev + 1);
  };

  const handleAddTask = () => {
      if(!selectedClient || !taskForm.title || !taskForm.startDate) return alert("Ingrese título y fecha de inicio.");
      const newTask: Task = {
          id: Date.now().toString(),
          clientId: selectedClient.id,
          title: taskForm.title,
          startDate: taskForm.startDate,
          endDate: taskForm.endDate || taskForm.startDate,
          completed: false,
          createdAt: new Date().toISOString()
      };
      const updatedClient = { ...selectedClient };
      if(!updatedClient.tasks) updatedClient.tasks = [];
      updatedClient.tasks.push(newTask);
      db.saveClient(updatedClient);
      
      // Log System Note
      addSystemNote(updatedClient, `Tarea creada: "${taskForm.title}" para ${new Date(taskForm.startDate).toLocaleDateString()}`);
      
      setSelectedClient(updatedClient);
      setTaskForm({ title: '', startDate: '', endDate: '' });
      setShowTaskForm(false);
      setRefresh(prev => prev + 1);
  };

  const handleToggleTask = (taskId: string) => {
      if(!selectedClient || !selectedClient.tasks) return;
      const updatedClient = { ...selectedClient };
      const task = updatedClient.tasks.find(t => t.id === taskId);
      updatedClient.tasks = updatedClient.tasks?.map(t => t.id === taskId ? { ...t, completed: !t.completed } : t);
      
      db.saveClient(updatedClient);
      
      if (task) {
          addSystemNote(updatedClient, `Tarea ${!task.completed ? 'completada' : 'reabierta'}: "${task.title}"`);
      }
      
      setSelectedClient(updatedClient);
      setRefresh(prev => prev + 1);
  };

  const confirmDeleteClient = () => {
    if (!selectedClient) return;
    if (!canDelete) {
        alert("Acción no permitida.");
        return;
    }
    db.deleteClient(selectedClient.id);
    setSelectedClient(null);
    setEditForm(null);
    setShowDeleteModal(false);
    if (onClearSelection) onClearSelection(); // Notify parent
    setRefresh(prev => prev + 1);
  };

  const toggleEditMode = () => {
    if (!canEditClient) return; 
    if (isEditing) {
      setIsEditing(false);
      setEditForm(selectedClient); 
    } else {
      setIsEditing(true);
      setEditForm(selectedClient);
    }
  };

  const handleSaveEdit = () => {
    if (editForm && canEditClient && selectedClient) {
      // Check if sellerId changed to log it
      const prevSeller = selectedClient.sellerId;
      const newSeller = editForm.sellerId;
      
      db.updateClient(editForm);
      
      if (prevSeller !== newSeller) {
          addSystemNote(editForm, `Vendedor asignado actualizado: ${prevSeller || 'N/A'} -> ${newSeller || 'N/A'}`);
      } else {
          addSystemNote(editForm, "Ficha de cliente editada/actualizada.");
      }
      
      setSelectedClient(editForm);
      setIsEditing(false);
      setRefresh(prev => prev + 1);
      alert('Cliente actualizado exitosamente.');
    }
  };

  const handleRateClient = (rating: number) => {
      if(selectedClient && canEditClient) {
          const updated = { ...selectedClient, rating };
          db.updateClient(updated);
          addSystemNote(updated, `Calificación actualizada: ${rating} estrellas.`);
          setSelectedClient(updated);
          setEditForm(updated);
          setRefresh(prev => prev + 1);
      }
  };

  const handleEditChange = (field: keyof Client, value: string) => {
    if (editForm) {
      setEditForm({ ...editForm, [field]: value });
    }
  };
  
  const handleExportCSV = () => {
      const data = filteredClients.map(c => ({
          ID: c.id,
          Nombre: c.nombre,
          Apellido: c.apellido,
          Telefono: c.telefono,
          Email: c.email,
          DNI: c.dni,
          Localidad: c.localidad,
          Direccion: c.direccion,
          Rating: c.rating || 0
      }));
      const columns = [
          { header: 'ID', key: 'ID' },
          { header: 'Nombre', key: 'Nombre' },
          { header: 'Apellido', key: 'Apellido' },
          { header: 'Teléfono', key: 'Telefono' },
          { header: 'Email', key: 'Email' },
          { header: 'DNI', key: 'DNI' },
          { header: 'Localidad', key: 'Localidad' },
          { header: 'Dirección', key: 'Direccion' },
          { header: 'Rating', key: 'Rating' },
      ];
      exportToCSV(data, 'Clientes_Lienzo', columns);
  };

  const handleExportPDF = () => {
      generateClientReport(filteredClients);
  };

  const handleDownloadComanda = (quote: Quote) => {
      if(!selectedClient) return;
      generateOrderCommandPDF(quote, selectedClient);
      addSystemNote(selectedClient, `Descarga de Comanda/Orden PDF (Pedido #${quote.id}).`);
  };

  const openWhatsApp = () => {
      if(!selectedClient?.telefono) return;
      const number = selectedClient.telefono.replace(/\D/g, '');
      window.open(`https://wa.me/${number}`, '_blank');
      if (selectedClient) {
          addSystemNote(selectedClient, "Apertura de chat WhatsApp Web.");
      }
  };

  const getSellerName = (email?: string) => {
      if (!email) return 'Sin Asignar';
      const m = teamMembers.find(t => t.email === email);
      return m ? m.fullName : email;
  };

  const inputClass = "w-full p-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-gray-900 text-sm";

  // --- RENDER SELECTED CLIENT (FULL SHEET VIEW) ---
  if (selectedClient) {
      const needsFollowUp = isClientNeedingFollowUp(selectedClient);
      
      return (
          <div className="animate-slideUp pb-20 bg-gray-50 min-h-full">
              {/* HEADER ACTIONS */}
              <div className="flex justify-between items-center mb-6 px-1">
                  <button 
                    onClick={handleBackToList}
                    className="flex items-center text-slate-700 hover:text-black font-bold px-4 py-2 bg-white rounded-xl shadow-sm border border-gray-200 transition-colors"
                  >
                      <ArrowLeft size={20} className="mr-2"/> VOLVER AL LISTADO
                  </button>
                  <div className="flex gap-2">
                      {canDelete && (
                          <button onClick={() => setShowDeleteModal(true)} className="flex items-center text-red-600 bg-white border border-red-200 hover:bg-red-50 px-4 py-2 rounded-xl text-sm font-bold transition-colors shadow-sm">
                              <Trash2 size={16} className="mr-2"/> Eliminar Cliente
                          </button>
                      )}
                  </div>
              </div>

              {/* MAIN LAYOUT */}
              <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">
                  
                  {/* LEFT COLUMN (2/3): HEADER + NOTES + ORDERS */}
                  <div className="lg:col-span-2 space-y-6">
                      
                      {/* HEADER CARD */}
                      <div className={`bg-white rounded-2xl shadow-sm border border-gray-200 p-6 ${needsFollowUp ? 'bg-red-50/20 ring-2 ring-red-100' : ''}`}>
                          <div className="flex justify-between items-start">
                              <div className="flex items-center gap-4">
                                  <div className={`w-16 h-16 rounded-full flex items-center justify-center font-black text-2xl shadow-inner ${needsFollowUp ? 'bg-red-100 text-red-600' : 'bg-slate-900 text-white'}`}>
                                      {selectedClient.nombre.charAt(0).toUpperCase()}
                                  </div>
                                  <div>
                                      {isEditing && editForm ? (
                                          <div className="space-y-2">
                                              <div className="flex gap-2 mb-2">
                                                  <input className={inputClass} value={editForm.nombre} onChange={(e) => handleEditChange('nombre', e.target.value)} placeholder="Nombre" />
                                                  <input className={inputClass} value={editForm.apellido} onChange={(e) => handleEditChange('apellido', e.target.value)} placeholder="Apellido" />
                                              </div>
                                              {/* ADMIN CAN RE-ASSIGN SELLER HERE */}
                                              {canReassign && (
                                                  <div className="flex items-center gap-2 bg-blue-50 p-2 rounded border border-blue-100">
                                                      <Briefcase size={14} className="text-blue-600"/>
                                                      <select 
                                                          className="bg-transparent text-xs font-bold text-blue-800 outline-none w-full"
                                                          value={editForm.sellerId || ''}
                                                          onChange={(e) => handleEditChange('sellerId', e.target.value)}
                                                      >
                                                          <option value="">Sin Vendedor Asignado</option>
                                                          {teamMembers.filter(m => m.role === 'Vendedor').map(m => (
                                                              <option key={m.email} value={m.email}>{m.fullName}</option>
                                                          ))}
                                                          {/* Also show owners/admins as options if needed */}
                                                          {teamMembers.filter(m => m.role === 'Dueño' || m.role === 'Gerencia').map(m => (
                                                              <option key={m.email} value={m.email}>{m.fullName} ({m.role})</option>
                                                          ))}
                                                      </select>
                                                  </div>
                                              )}
                                          </div>
                                      ) : (
                                          <h1 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                                              {selectedClient.nombre} {selectedClient.apellido}
                                              {!canEditClient && <span title="Solo lectura"><Lock size={16} className="text-gray-400"/></span>}
                                          </h1>
                                      )}
                                      <div className="flex items-center gap-2 mt-1">
                                          <span className="text-xs text-gray-400 font-bold">#{selectedClient.id}</span>
                                          {!isEditing && <span className="text-[10px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded border border-gray-200" title="Vendedor Asignado">Atiende: {getSellerName(selectedClient.sellerId)}</span>}
                                          
                                          <div className="flex text-yellow-400 ml-2">
                                              {[1, 2, 3, 4, 5].map((star) => (
                                                  <button key={star} onClick={() => handleRateClient(star)} disabled={!canEditClient} className={`focus:outline-none ${!canEditClient ? 'cursor-default' : ''}`}>
                                                      <Star size={14} fill={(selectedClient.rating || 0) >= star ? "#fbbf24" : "none"} stroke="#fbbf24" />
                                                  </button>
                                              ))}
                                          </div>
                                          {canEditClient && (
                                              <>
                                                {isEditing ? (
                                                    <div className="flex gap-2 ml-2">
                                                        <button onClick={handleSaveEdit} className="text-green-600 font-bold text-xs hover:underline">Guardar</button>
                                                        <button onClick={toggleEditMode} className="text-gray-500 font-bold text-xs hover:underline">Cancelar</button>
                                                    </div>
                                                ) : (
                                                    <button onClick={toggleEditMode} className="text-blue-600 font-bold text-xs hover:underline ml-2 flex items-center">
                                                        <Edit size={10} className="mr-1"/> Editar
                                                    </button>
                                                )}
                                              </>
                                          )}
                                      </div>
                                  </div>
                              </div>
                              {needsFollowUp && (
                                  <div className="flex flex-col items-end">
                                      <span className="bg-red-100 text-red-600 text-[10px] font-bold px-3 py-1 rounded-full border border-red-200 animate-pulse mb-1">
                                          SEGUIMIENTO
                                      </span>
                                      <span className="text-[10px] text-red-400 font-medium">Revisar cotizaciones</span>
                                  </div>
                              )}
                          </div>
                      </div>

                      {/* BITÁCORA (NOTAS) */}
                      <div className="bg-yellow-50 rounded-2xl shadow-sm border border-yellow-200 p-6 flex flex-col h-[350px] relative">
                          <h3 className="font-black text-slate-900 text-sm uppercase tracking-wide flex items-center gap-2 mb-4">
                              <StickyNote size={18} className="text-yellow-600"/> Bitácora de Cliente
                          </h3>
                          
                          <div className="flex-1 overflow-y-auto space-y-3 mb-4 pr-2 custom-scrollbar bg-white/50 rounded-xl p-3 border border-yellow-100">
                              {selectedClient.notas.slice().reverse().map(note => (
                                  <div key={note.id} className={`p-3 rounded-lg shadow-sm border relative text-sm ${note.isSystem ? 'bg-gray-50 border-gray-200 text-gray-600 italic' : 'bg-white border-yellow-100 text-slate-800'}`}>
                                      <p className="leading-relaxed text-xs">
                                          {note.isSystem && <Zap size={10} className="inline mr-1 text-gray-400"/>}
                                          <span className="font-bold mr-1">{note.author}:</span>
                                          {note.text}
                                      </p>
                                      <p className="text-[10px] text-gray-400 mt-1 text-right">{new Date(note.date).toLocaleString()}</p>
                                  </div>
                              ))}
                              {selectedClient.notas.length === 0 && (
                                  <div className="h-full flex flex-col items-center justify-center text-gray-400 opacity-60">
                                      <StickyNote size={32} className="mb-2"/>
                                      <p className="text-xs font-bold">Sin notas registradas</p>
                                  </div>
                              )}
                          </div>

                          <div className="relative">
                              <input 
                                  ref={noteInputRef}
                                  className="w-full pl-4 pr-12 py-3 bg-white border border-yellow-200 rounded-xl focus:outline-none focus:border-yellow-400 text-sm font-medium placeholder-gray-400"
                                  placeholder="Escribir nota o etiquetar @..."
                                  value={noteText}
                                  onChange={handleNoteChange}
                                  onKeyPress={(e) => e.key === 'Enter' && handleAddNote()}
                              />
                              <button 
                                  onClick={handleAddNote}
                                  className="absolute right-1 top-1 p-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 transition-colors shadow-sm"
                              >
                                  <ArrowRight size={16}/>
                              </button>

                              {showMentionList && suggestionList.length > 0 && (
                                  <div className="absolute bottom-12 left-0 w-64 bg-white border border-gray-200 rounded-xl shadow-2xl overflow-hidden z-20 animate-slideUp">
                                      <div className="bg-slate-900 text-white text-[10px] uppercase font-bold p-2">
                                          Etiquetar a:
                                      </div>
                                      <ul className="max-h-40 overflow-y-auto custom-scrollbar">
                                          {suggestionList.map((item, idx) => (
                                              <li 
                                                key={idx} 
                                                onClick={() => insertMention(item.tag)}
                                                className="px-3 py-2 hover:bg-blue-50 cursor-pointer text-xs font-bold text-gray-700 flex justify-between items-center"
                                              >
                                                  {item.label}
                                                  <span className="text-blue-500">{item.tag}</span>
                                              </li>
                                          ))}
                                      </ul>
                                  </div>
                              )}
                          </div>
                          <p className="text-[10px] text-gray-400 mt-1 ml-1 flex items-center">
                              <AtSign size={10} className="mr-1"/> Usa @ para notificar a Gerencia o Admin.
                          </p>
                      </div>

                      {/* ORDER HISTORY */}
                      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
                          <div className="flex justify-between items-center mb-4">
                              <h3 className="font-black text-slate-900 text-sm uppercase tracking-wide flex items-center gap-2">
                                  <History size={18} className="text-blue-600"/> Pedidos Realizados
                              </h3>
                              {canEditClient && (
                                  <button 
                                      onClick={() => onCreateQuote && onCreateQuote(selectedClient)}
                                      className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-lg text-xs font-bold shadow-md transition-all uppercase"
                                  >
                                      <Plus size={14} /> Nuevo
                                  </button>
                              )}
                          </div>
                          
                          <div className="space-y-3">
                              {clientQuotes.map(q => (
                                  <div key={q.id} className="flex justify-between items-center p-4 bg-gray-50 border border-gray-200 rounded-xl hover:bg-white hover:shadow-md transition-all">
                                      <div>
                                          <div className="flex items-center gap-2">
                                              <span className="font-bold text-slate-900 text-sm">#{q.id}</span>
                                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                                                  q.estado === QuoteStatus.ACCEPTED ? 'bg-green-100 text-green-700' :
                                                  q.estado === QuoteStatus.PENDING ? 'bg-yellow-100 text-yellow-700' :
                                                  q.estado === QuoteStatus.REJECTED ? 'bg-red-100 text-red-700' : 'bg-gray-200 text-gray-600'
                                              }`}>{q.estado}</span>
                                          </div>
                                          <p className="text-xs text-gray-500 mt-1">{new Date(q.fecha).toLocaleDateString()} • {q.items.length} items</p>
                                      </div>
                                      <div className="flex items-center gap-3">
                                          <p className="font-black text-slate-900 text-base">${q.total.toLocaleString()}</p>
                                          <div className="flex gap-1">
                                              <button onClick={() => setViewingQuote(q)} className="p-1.5 text-gray-500 hover:text-black hover:bg-gray-200 rounded" title="Ver"><Eye size={16}/></button>
                                              {canEditClient && onEditQuote && (
                                                  <button onClick={() => onEditQuote(q)} className="p-1.5 text-blue-500 hover:bg-blue-50 rounded" title="Editar"><Pencil size={16}/></button>
                                              )}
                                              <button onClick={() => handleDownloadComanda(q)} className="p-1.5 text-orange-500 hover:bg-orange-50 rounded" title="Comanda"><Package size={16}/></button>
                                          </div>
                                      </div>
                                  </div>
                              ))}
                              {clientQuotes.length === 0 && (
                                  <div className="text-center py-8 border-2 border-dashed border-gray-200 rounded-xl bg-gray-50/50">
                                      <p className="text-xs text-gray-400 font-bold">Sin historial de pedidos.</p>
                                  </div>
                              )}
                          </div>
                      </div>

                  </div>

                  {/* RIGHT COLUMN (1/3) */}
                  <div className="space-y-6">
                      {/* CLIENT DATA */}
                      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 space-y-4">
                          <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest">Datos de Contacto</h4>
                          <div className="space-y-3">
                              <div className="flex items-center gap-3 text-sm">
                                  <div className="bg-blue-50 p-2 rounded-full text-blue-600"><Mail size={14}/></div>
                                  {isEditing && editForm ? (
                                      <input className={inputClass} value={editForm.email || ''} onChange={(e) => handleEditChange('email', e.target.value)} />
                                  ) : (
                                      <span className="font-medium text-gray-700 truncate block w-full">{selectedClient.email || '-'}</span>
                                  )}
                              </div>
                              <div className="flex items-center gap-3 text-sm">
                                  <div className="bg-green-50 p-2 rounded-full text-green-600"><Phone size={14}/></div>
                                  {isEditing && editForm ? (
                                      <input className={inputClass} value={editForm.telefono || ''} onChange={(e) => handleEditChange('telefono', e.target.value)} />
                                  ) : (
                                      <div className="flex justify-between w-full items-center">
                                          <span className="font-medium text-gray-700">{selectedClient.telefono || '-'}</span>
                                          {selectedClient.telefono && <button onClick={openWhatsApp} className="text-[10px] text-green-600 font-bold border border-green-200 px-2 rounded hover:bg-green-50">WA</button>}
                                      </div>
                                  )}
                              </div>
                              <div className="flex items-center gap-3 text-sm">
                                  <div className="bg-orange-50 p-2 rounded-full text-orange-600"><MapPin size={14}/></div>
                                  {isEditing && editForm ? (
                                      <div className="w-full space-y-1">
                                          <LocationAutocomplete className={inputClass} value={editForm.localidad || ''} onChange={(val) => handleEditChange('localidad', val)} placeholder="Loc" />
                                          <input className={inputClass} value={editForm.direccion || ''} onChange={(e) => handleEditChange('direccion', e.target.value)} placeholder="Dir" />
                                      </div>
                                  ) : (
                                      <div className="flex flex-col">
                                          <span className="font-bold text-gray-800 text-xs">{selectedClient.localidad || 'Sin localidad'}</span>
                                          <span className="text-gray-500 text-[10px]">{selectedClient.direccion}</span>
                                      </div>
                                  )}
                              </div>
                              <div className="flex items-center gap-3 text-sm">
                                  <div className="bg-gray-100 p-2 rounded-full text-gray-600"><CreditCard size={14}/></div>
                                  {isEditing && editForm ? (
                                      <input className={inputClass} value={editForm.dni || ''} onChange={(e) => handleEditChange('dni', e.target.value)} placeholder="DNI" />
                                  ) : (
                                      <span className="font-mono text-gray-600 text-xs">{selectedClient.dni || 'Sin DNI'}</span>
                                  )}
                              </div>
                          </div>
                      </div>

                      {/* TASKS */}
                      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 flex flex-col h-[300px]">
                          <div className="flex justify-between items-center mb-4">
                              <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                  <CalendarCheck size={14}/> Tareas
                              </h4>
                              {canEditClient && (
                                  <button onClick={() => setShowTaskForm(!showTaskForm)} className="text-blue-600 hover:bg-blue-50 p-1 rounded transition-colors">
                                      <Plus size={16}/>
                                  </button>
                              )}
                          </div>

                          {showTaskForm && canEditClient && (
                              <div className="mb-2 p-2 bg-gray-50 rounded border border-gray-200 text-sm space-y-2">
                                  <input className={inputClass} placeholder="Título..." value={taskForm.title} onChange={e => setTaskForm({...taskForm, title: e.target.value})} />
                                  <input type="date" className={inputClass} value={taskForm.startDate} onChange={e => setTaskForm({...taskForm, startDate: e.target.value})} />
                                  <button onClick={handleAddTask} className="w-full bg-blue-600 text-white text-xs font-bold py-1.5 rounded">Guardar</button>
                              </div>
                          )}

                          <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                              {selectedClient.tasks?.slice().reverse().map(task => (
                                  <div key={task.id} className={`flex items-start gap-2 p-2 rounded border text-xs ${task.completed ? 'bg-gray-50 opacity-60 border-transparent' : 'bg-white border-blue-100 shadow-sm'}`}>
                                      <button onClick={() => canEditClient && handleToggleTask(task.id)} className={`mt-0.5 ${task.completed ? 'text-green-500' : 'text-gray-300 hover:text-blue-500'} ${!canEditClient ? 'cursor-default' : ''}`}>
                                          {task.completed ? <CheckCircle2 size={14}/> : <div className="w-3.5 h-3.5 rounded-full border border-current"></div>}
                                      </button>
                                      <div>
                                          <p className={`font-bold ${task.completed ? 'line-through text-gray-500' : 'text-slate-800'}`}>{task.title}</p>
                                          <p className="text-[10px] text-gray-400">{new Date(task.startDate).toLocaleDateString()}</p>
                                      </div>
                                  </div>
                              ))}
                              {(!selectedClient.tasks || selectedClient.tasks.length === 0) && (
                                  <p className="text-center text-gray-400 text-xs mt-10">Sin tareas pendientes.</p>
                              )}
                          </div>
                      </div>
                  </div>
              </div>

              {/* MODALS */}
              {showDeleteModal && (
                  <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-50 p-4">
                      <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 animate-scaleIn">
                          <div className="flex justify-center mb-4 text-red-500">
                              <div className="bg-red-100 p-3 rounded-full"><Trash2 size={32} /></div>
                          </div>
                          <h3 className="text-lg font-bold text-center text-gray-900 mb-2">¿Eliminar Cliente?</h3>
                          <div className="flex gap-3">
                              <button onClick={() => setShowDeleteModal(false)} className="flex-1 py-2 px-3 rounded-lg border border-gray-300 text-gray-700 font-bold hover:bg-gray-50 text-sm">Cancelar</button>
                              <button onClick={confirmDeleteClient} className="flex-1 py-2 px-3 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700 shadow-md text-sm">Sí, Eliminar</button>
                          </div>
                      </div>
                  </div>
              )}
              {viewingQuote && (
                  <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-60 backdrop-blur-sm p-4">
                      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full flex flex-col max-h-[85vh] animate-scaleIn overflow-hidden border border-gray-200">
                          <div className="bg-slate-900 p-4 flex justify-between items-center text-white">
                              <div>
                                  <h3 className="text-lg font-bold">Detalle Cotización #{viewingQuote.id}</h3>
                                  <p className="text-xs text-gray-400">{new Date(viewingQuote.fecha).toLocaleString()}</p>
                              </div>
                              <button onClick={() => setViewingQuote(null)} className="text-gray-400 hover:text-white"><X size={24}/></button>
                          </div>
                          <div className="p-6 overflow-y-auto">
                              <table className="w-full text-sm text-left mb-4">
                                  <thead className="bg-gray-100 text-slate-700 font-bold text-xs uppercase">
                                      <tr><th className="p-3 text-center">Cant</th><th className="p-3">Medidas</th><th className="p-3">Modelo</th><th className="p-3 text-right">Precio</th></tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-200 border border-gray-200">
                                      {viewingQuote.items.map((item, idx) => (
                                          <tr key={idx}><td className="p-3 font-bold text-center text-slate-900">{item.cantidad}</td><td className="p-3 font-medium">{item.forma === 'Circular' ? `Ø ${item.ancho} cm` : `${item.ancho}x${item.alto} cm`}</td><td className="p-3 text-gray-500">{item.tipo} {item.forma}</td><td className="p-3 text-right font-bold text-slate-700">${item.subtotal.toLocaleString()}</td></tr>
                                      ))}
                                  </tbody>
                              </table>
                              <div className="flex justify-end border-t border-gray-200 pt-4"><div className="text-right"><p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Total Final</p><p className="text-3xl font-black text-slate-900">${viewingQuote.total.toLocaleString()}</p></div></div>
                          </div>
                      </div>
                  </div>
              )}
          </div>
      );
  }
  
  // ... (Render for List View remains unchanged)
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 flex flex-col h-[calc(100vh-140px)] animate-fadeIn overflow-hidden">
        {/* HEADER TOOLBAR */}
        <div className="p-4 border-b border-gray-200 bg-gray-50 flex flex-col md:flex-row gap-4 justify-between items-center">
            <div className="flex gap-4 items-center flex-1 w-full">
                {userRole === 'Vendedor' && (
                    <div className="flex bg-gray-200 p-1 rounded-lg shrink-0">
                        <button onClick={() => setViewMode('my_clients')} className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase transition-all ${viewMode === 'my_clients' ? 'bg-white shadow text-slate-900' : 'text-gray-500 hover:text-gray-700'}`}>Mis Clientes</button>
                        <button onClick={() => setViewMode('all_clients')} className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase transition-all ${viewMode === 'all_clients' ? 'bg-white shadow text-slate-900' : 'text-gray-500 hover:text-gray-700'}`}>Global / Todos</button>
                    </div>
                )}
                <div className="relative w-full md:w-80">
                    <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
                    <input className="w-full pl-10 pr-10 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm font-medium" placeholder="Buscar cliente..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
                    {searchTerm && (
                        <button onClick={() => setSearchTerm('')} className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600 transition-colors">
                            <X size={16} />
                        </button>
                    )}
                </div>
            </div>
            <div className="flex items-center gap-3 w-full md:w-auto overflow-x-auto">
                <button onClick={() => setShowFollowUpOnly(!showFollowUpOnly)} className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wide flex items-center justify-center transition-all shadow-sm ${showFollowUpOnly ? 'bg-red-600 text-white' : 'bg-white border border-gray-300 text-gray-600 hover:bg-gray-100'}`}><Clock size={14} className="mr-2"/>{showFollowUpOnly ? 'Filtro Activo (+48h)' : 'Pendientes (+48h)'}</button>
                <div className="h-6 w-px bg-gray-300 mx-1"></div>
                <button onClick={handleExportCSV} className="bg-green-50 text-green-700 hover:bg-green-100 border border-green-200 p-2 rounded-lg transition-colors" title="Exportar CSV"><Download size={18}/></button>
                <button onClick={handleExportPDF} className="bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 p-2 rounded-lg transition-colors" title="Exportar PDF"><FileText size={18}/></button>
            </div>
        </div>
        {/* LIST */}
        <div className="flex-1 overflow-auto">
            <table className="w-full text-sm text-left">
                <thead className="bg-white text-gray-500 font-bold uppercase text-xs sticky top-0 z-10 shadow-sm">
                    <tr><th className="p-4 pl-6">Cliente</th><th className="p-4">Contacto</th><th className="p-4">Ubicación</th><th className="p-4 text-center">Rating</th><th className="p-4 w-10"></th></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                    {filteredClients.map(client => (
                        <tr key={client.id} onClick={() => handleSelectClient(client)} className={`hover:bg-blue-50/50 cursor-pointer transition-colors group ${isClientNeedingFollowUp(client) ? 'bg-red-50/30' : ''}`}>
                            <td className="p-4 pl-6"><div className="flex items-center"><div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg mr-3 shadow-sm ${isClientNeedingFollowUp(client) ? 'bg-red-100 text-red-600' : 'bg-slate-100 text-slate-600'}`}>{client.nombre.charAt(0).toUpperCase()}</div><div><p className={`font-bold text-base flex items-center gap-2 ${isClientNeedingFollowUp(client) ? 'text-red-700' : 'text-slate-900'}`}>{client.nombre} {client.apellido} {userRole === 'Vendedor' && client.sellerId !== user?.email && <span title="Cliente Global"><Globe size={12} className="text-gray-400"/></span>}</p>{isClientNeedingFollowUp(client) && <span className="text-[10px] bg-red-100 text-red-600 px-2 py-0.5 rounded font-bold uppercase animate-pulse">Seguimiento</span>}</div></div></td>
                            <td className="p-4 text-gray-600"><div className="flex flex-col gap-1"><span className="flex items-center"><Phone size={12} className="mr-1"/> {client.telefono || '-'}</span><span className="flex items-center"><Mail size={12} className="mr-1"/> {client.email || '-'}</span></div></td>
                            <td className="p-4 text-gray-600 font-medium"><MapPin size={14} className="inline mr-1 text-gray-400"/>{client.localidad || '-'}</td>
                            <td className="p-4 text-center"><div className="flex items-center justify-center text-yellow-400"><span className="font-bold text-gray-600 mr-1 text-xs">{client.rating || 0}</span><Star size={14} fill={(client.rating || 0) > 0 ? "currentColor" : "none"} stroke="currentColor"/></div></td>
                            <td className="p-4 text-right pr-6"><ArrowRight size={18} className="text-gray-300 group-hover:text-blue-600 transition-colors"/></td>
                        </tr>
                    ))}
                    {filteredClients.length === 0 && <tr><td colSpan={5} className="p-12 text-center text-gray-400">No se encontraron clientes.</td></tr>}
                </tbody>
            </table>
        </div>
    </div>
  );
};

export default ClientList;
