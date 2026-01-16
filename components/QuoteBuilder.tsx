
import React, { useState, useEffect } from 'react';
import { db } from '../services/db';
import { Client, BastidorType, BastidorShape, QuoteItem, Quote, QuoteStatus } from '../types';
import { Plus, Trash2, Save, Printer, UserPlus, X, Edit, Search, RotateCcw, Check, History, CreditCard, Banknote, Pencil } from 'lucide-react';
import { generateQuotePDF } from '../services/pdfGenerator';
import LocationAutocomplete from './LocationAutocomplete';
import { calculateQuoteProfitability } from '../services/costs';
import { auth } from '../services/auth';

interface QuoteBuilderProps {
  initialQuote?: Quote | null;
  initialClientId?: number | null;
  onClear?: () => void;
}

// Interface explícita para el formulario
interface ClientFormState {
  nombre: string;
  apellido: string;
  email: string;
  dni: string;
  direccion: string;
  telefono: string;
  localidad: string;
}

const DRAFT_KEY = 'lienzo_quote_draft';

const QuoteBuilder: React.FC<QuoteBuilderProps> = ({ initialQuote, initialClientId, onClear }) => {
  const [clients, setClients] = useState<Client[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<number>(0);
  const [currentQuoteId, setCurrentQuoteId] = useState<number>(0);

  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);
  const [showNewClient, setShowNewClient] = useState(false);
  
  const [clientForm, setClientForm] = useState<ClientFormState>({
    nombre: '', apellido: '', email: '', dni: '', 
    direccion: '', telefono: '', localidad: ''
  });

  const [items, setItems] = useState<QuoteItem[]>([]);
  const [shipping, setShipping] = useState<number | ''>('');
  const [freeShipping, setFreeShipping] = useState<boolean>(false);
  const [discount, setDiscount] = useState<number | ''>(''); 
  const [manualTotal, setManualTotal] = useState<number | ''>(''); 
  const [observations, setObservations] = useState('');
  const [deliveryLocation, setDeliveryLocation] = useState<string>(''); 

  // Payment Logic State
  // Changed to accept null/undefined to allow "No Promo" state
  const [paymentMode, setPaymentMode] = useState<'cash' | 'installments' | null>('cash');
  const [installments, setInstallments] = useState<number>(3); 

  const [itemAncho, setItemAncho] = useState<number | ''>('');
  const [itemAlto, setItemAlto] = useState<number | ''>('');
  const [itemTipo, setItemTipo] = useState<BastidorType>(BastidorType.CLASSIC);
  const [itemForma, setItemForma] = useState<BastidorShape>(BastidorShape.STANDARD);
  const [itemCant, setItemCant] = useState<number | ''>('');
  const [itemPrecio, setItemPrecio] = useState<number | ''>('');

  const [sysParams, setSysParams] = useState(db.getParameters());

  useEffect(() => {
    setClients(db.getClients());
    setSysParams(db.getParameters());
  }, []);

  // CARGA INICIAL Y RECUPERACIÓN DE BORRADOR
  useEffect(() => {
    if (initialQuote) {
      setCurrentQuoteId(initialQuote.id);
      setSelectedClientId(initialQuote.clientId || 0);
      setItems(initialQuote.items);
      setDiscount(initialQuote.descuentoGlobal === 0 ? '' : initialQuote.descuentoGlobal);
      setShipping(initialQuote.costoEnvio === 0 ? '' : initialQuote.costoEnvio);
      setFreeShipping(initialQuote.freeShipping || false);
      setObservations(initialQuote.observaciones);
      setDeliveryLocation(initialQuote.deliveryLocation || '');
      // Logic for existing quotes: if undefined, default to cash, otherwise respect saved state
      setPaymentMode(initialQuote.paymentMode === undefined ? 'cash' : initialQuote.paymentMode as any);
      setInstallments(initialQuote.installments || 3);
      setLastSavedTime(null);
      setDraftRestored(false);
      setManualTotal(''); 
      setClientForm({ nombre: '', apellido: '', email: '', dni: '', direccion: '', telefono: '', localidad: '' });
      setShowNewClient(false);
    } else if (initialClientId) {
      handleClearForm(); 
      setSelectedClientId(initialClientId);
    } else {
      const savedDraft = localStorage.getItem(DRAFT_KEY);
      if (savedDraft) {
        try {
          const draft: any = JSON.parse(savedDraft);
          
          if (currentQuoteId === 0 && (draft.items?.length > 0 || draft.selectedClientId || draft.clientForm)) {
            setSelectedClientId(draft.selectedClientId || 0);
            setItems(draft.items || []);
            setDiscount(draft.discount || '');
            setShipping(draft.shipping || '');
            setFreeShipping(draft.freeShipping || false);
            setManualTotal(draft.manualTotal || '');
            setObservations(draft.observations || '');
            setDeliveryLocation(draft.deliveryLocation || '');
            setPaymentMode(draft.paymentMode); // Can be null
            setInstallments(draft.installments || 3);
            
            if (draft.clientForm) {
                setClientForm({
                    nombre: draft.clientForm.nombre || '',
                    apellido: draft.clientForm.apellido || '',
                    email: draft.clientForm.email || '',
                    dni: draft.clientForm.dni || '',
                    direccion: draft.clientForm.direccion || '',
                    telefono: draft.clientForm.telefono || '',
                    localidad: draft.clientForm.localidad || ''
                });
                if (draft.clientForm.nombre) {
                    setShowNewClient(true);
                }
            }
            
            setDraftRestored(true);
            setTimeout(() => setDraftRestored(false), 5000); 
          }
        } catch (e) { console.error("Error loading draft", e); }
      }
    }
  }, [initialQuote, initialClientId]);

  const roundToHundreds = (num: number) => Math.round(num / 100) * 100;

  const calculateFinancials = () => {
      const subtotalList = items.reduce((acc, item) => acc + item.subtotal, 0);
      
      let bonusPercent = 0;
      let bonusLabel = '';
      
      if (sysParams.strategy.active && paymentMode) {
          if (paymentMode === 'cash') {
              bonusPercent = sysParams.strategy.bonificacionBase;
              bonusLabel = `Bonificación Pago Efectivo (${bonusPercent}%)`;
          } else if (paymentMode === 'installments') {
              bonusPercent = sysParams.strategy.bonificacionPromoCuotas;
              bonusLabel = `Bonificación Promo Cuotas (${bonusPercent}%)`;
          }
      }

      const bonusAmount = subtotalList * (bonusPercent / 100);
      const subtotalAfterBonus = subtotalList - bonusAmount;

      const manualDiscVal = Number(discount) || 0;
      const extraDiscountAmount = subtotalAfterBonus * (manualDiscVal / 100);
      const subtotalAfterExtra = subtotalAfterBonus - extraDiscountAmount;

      const shippingCost = freeShipping ? 0 : (Number(shipping) || 0);

      const finalTotalRaw = subtotalAfterExtra + shippingCost;
      const finalTotal = roundToHundreds(finalTotalRaw);

      return {
          subtotalList,
          bonusPercent,
          bonusAmount,
          bonusLabel,
          extraDiscountAmount,
          shippingCost,
          finalTotal
      };
  };

  const financials = calculateFinancials();

  useEffect(() => {
    if (currentQuoteId === 0) {
      const draftState = {
        selectedClientId,
        items,
        discount,
        shipping,
        freeShipping,
        manualTotal,
        observations,
        deliveryLocation,
        clientForm,
        showNewClient,
        paymentMode,
        installments,
        updatedAt: Date.now()
      };
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draftState));
    }
  }, [selectedClientId, items, discount, shipping, freeShipping, manualTotal, observations, deliveryLocation, currentQuoteId, clientForm, showNewClient, paymentMode, installments]);

  const handleClearForm = () => {
    setCurrentQuoteId(0);
    setSelectedClientId(0);
    setItems([]);
    setDiscount('');
    setShipping('');
    setFreeShipping(false);
    setManualTotal('');
    setObservations('');
    setDeliveryLocation('');
    setPaymentMode('cash');
    setInstallments(3);
    setLastSavedTime(null);
    setDraftRestored(false);
    setClientForm({ nombre: '', apellido: '', email: '', dni: '', direccion: '', telefono: '', localidad: '' });
    setShowNewClient(false);
    localStorage.removeItem(DRAFT_KEY);
    if (onClear) onClear();
  };

  const handleClientFormChange = (field: keyof ClientFormState, value: string) => {
    setClientForm(prev => ({ ...prev, [field]: value }));
  };

  const handleSaveClient = () => {
    // CORRECCIÓN: Apellido ya no es obligatorio
    if (!clientForm.nombre) {
        alert("El nombre es obligatorio.");
        return;
    }
    const user = auth.getUser();
    const existingClient = clients.find(c => c.id === selectedClientId);
    const clientData: Client = {
      id: existingClient ? existingClient.id : Date.now(), // Asegurar ID
      sellerId: existingClient ? existingClient.sellerId : (user?.email || 'unknown'),
      nombre: clientForm.nombre,
      apellido: clientForm.apellido,
      email: clientForm.email,
      dni: clientForm.dni,
      direccion: clientForm.direccion,
      telefono: clientForm.telefono,
      localidad: clientForm.localidad,
      createdAt: existingClient ? existingClient.createdAt : new Date().toISOString(),
      notas: existingClient ? existingClient.notas : []
    };
    const saved = db.saveClient(clientData);
    setClients(db.getClients());
    setSelectedClientId(saved.id);
    setShowNewClient(false);
    setClientForm({ nombre: '', apellido: '', email: '', dni: '', direccion: '', telefono: '', localidad: '' });
  };

  const handleEditSelectedClient = () => {
    const client = clients.find(c => c.id === selectedClientId);
    if (client) {
      setClientForm({
        nombre: client.nombre,
        apellido: client.apellido,
        email: client.email || '',
        dni: client.dni,
        direccion: client.direccion,
        telefono: client.telefono,
        localidad: client.localidad
      });
      setShowNewClient(true);
    }
  };

  const handleShapeChange = (shape: BastidorShape) => {
    setItemForma(shape);
    if (shape === BastidorShape.BOX || shape === BastidorShape.CIRCULAR) {
        setItemTipo(BastidorType.PROFESSIONAL);
    }
  };

  const handleAddItem = () => {
    const isCircular = itemForma === BastidorShape.CIRCULAR;
    const finalAncho = Number(itemAncho);
    const finalAlto = isCircular ? finalAncho : Number(itemAlto);
    const cant = Number(itemCant);
    const precio = Number(itemPrecio);

    if (!finalAncho || !cant || !precio || (!isCircular && !finalAlto)) {
      alert("Por favor complete las medidas, cantidad y precio correctamente.");
      return;
    }
    const newItem: QuoteItem = {
      id: Math.random().toString(36).substr(2, 9),
      ancho: finalAncho,
      alto: finalAlto,
      tipo: itemTipo,
      forma: itemForma,
      tela: 'Algodón 100%',
      cantidad: cant,
      precioUnitario: precio,
      subtotal: precio * cant
    };
    setItems([...items, newItem]);
    setManualTotal(''); 
    setItemAncho('');
    setItemAlto('');
    setItemPrecio('');
    setItemCant('');
  };

  const handleRemoveItem = (id: string) => {
    setItems(items.filter(i => i.id !== id));
    setManualTotal('');
  };

  const handleEditItem = (item: QuoteItem) => {
    handleRemoveItem(item.id);
    setItemAncho(item.ancho);
    setItemAlto(item.alto); 
    setItemTipo(item.tipo);
    setItemForma(item.forma);
    setItemCant(item.cantidad);
    setItemPrecio(item.precioUnitario);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveQuote = (generatePdf: boolean) => {
    if (items.length === 0) {
      alert("Agregue al menos un ítem a la lista para cotizar.");
      return;
    }
    if (initialQuote && initialQuote.estado === QuoteStatus.ACCEPTED && auth.getCurrentRole() === 'Vendedor') {
        alert("No tienes permisos para modificar una venta ya aceptada.");
        return;
    }

    const finalClientId = selectedClientId;
    const currentUser = auth.getUser();
    
    const costRefs = db.getCostReferences();
    const effectiveTotalDiscount = financials.subtotalList > 0 
        ? (1 - (financials.finalTotal - financials.shippingCost) / financials.subtotalList) * 100 
        : 0;
    
    const finalProfitStats = calculateQuoteProfitability(
        items, effectiveTotalDiscount, Number(shipping) || 0, freeShipping, costRefs
    );

    let sellerId = currentUser?.email || 'unknown';
    if (initialQuote && initialQuote.sellerId) {
        sellerId = initialQuote.sellerId;
    }

    const quoteToSave: Quote = {
      id: currentQuoteId, 
      clientId: finalClientId,
      sellerId: sellerId,
      fecha: initialQuote?.fecha || new Date().toISOString(), 
      items: items,
      descuentoGlobal: Number(discount) || 0, 
      costoEnvio: Number(shipping) || 0,
      freeShipping: freeShipping,
      deliveryLocation: deliveryLocation,
      total: financials.finalTotal, 
      estado: initialQuote ? initialQuote.estado : QuoteStatus.PENDING,
      productionStatus: initialQuote ? initialQuote.productionStatus : undefined,
      trackingNumber: initialQuote ? initialQuote.trackingNumber : undefined,
      observaciones: observations,
      pdfUrl: '',
      estimatedCost: finalProfitStats.isValid ? finalProfitStats.totalCost : undefined,
      netProfit: finalProfitStats.isValid ? finalProfitStats.netProfit : undefined,
      profitMargin: finalProfitStats.isValid ? finalProfitStats.profitMargin : undefined,
      paymentMode: paymentMode || undefined, // Can be undefined now
      installments: paymentMode === 'installments' ? installments : undefined
    };

    // 1. SAVE TO DB FIRST (Ensures persistence)
    const savedQuote = db.saveQuote(quoteToSave);
    setCurrentQuoteId(savedQuote.id);
    setLastSavedTime(new Date().toLocaleTimeString());
    localStorage.removeItem(DRAFT_KEY);

    // 2. GENERATE PDF IF REQUESTED
    if (generatePdf) {
      const client = finalClientId === 0 
        ? { id: 0, nombre: 'Consumidor', apellido: 'Final', email: '', dni: '', direccion: '', telefono: '', localidad: '', createdAt: '', notas: [] } as Client
        : clients.find(c => c.id === finalClientId);
      
      if (client) generateQuotePDF(savedQuote, client);
    } else {
        alert("Cotización guardada exitosamente.");
    }
    
    // 3. CLEAR FORM (Prepare for next)
    // Small timeout to ensure visual feedback before wipe, or immediate for efficiency
    setTimeout(() => {
        handleClearForm();
    }, 100);
  };

  const inputClass = "w-full p-2.5 border border-gray-400 rounded-lg outline-none focus:ring-2 focus:ring-slate-900 bg-white text-slate-900 font-bold shadow-sm placeholder-gray-500";
  const labelClass = "block text-xs font-bold text-gray-800 mb-1 uppercase tracking-wide";
  const isSpecialShape = itemForma === BastidorShape.BOX || itemForma === BastidorShape.CIRCULAR;
  const isCircular = itemForma === BastidorShape.CIRCULAR;

  const getShippingLabel = () => {
      if (deliveryLocation === 'Carlos Paz') return 'Punto de Retiro: Carlos Paz';
      if (deliveryLocation === 'Villa Devoto') return 'Punto de Retiro: Devoto';
      return 'Envío';
  };

  // Toggle helpers logic
  const togglePaymentMode = (mode: 'cash' | 'installments') => {
      if (paymentMode === mode) {
          setPaymentMode(null); // Deselect
      } else {
          setPaymentMode(mode);
      }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-140px)]">
      
      {/* HEADER */}
      <div className="flex justify-between items-center mb-4">
        <div className="flex items-center space-x-3">
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            {currentQuoteId > 0 ? `Editando Cotización #${currentQuoteId}` : 'Nueva Cotización'}
          </h2>
          {currentQuoteId > 0 && <span className="px-2 py-1 bg-yellow-100 text-yellow-800 text-xs font-bold rounded-full">Modo Edición</span>}
          {lastSavedTime && <span className="flex items-center text-xs text-green-600 font-bold animate-pulse"><Check size={12} className="mr-1"/> Guardado {lastSavedTime}</span>}
          {draftRestored && <span className="flex items-center text-xs text-blue-600 font-bold animate-pulse"><History size={12} className="mr-1"/> Borrador Recuperado</span>}
        </div>
        <button onClick={handleClearForm} className="flex items-center space-x-2 text-sm text-gray-600 hover:text-red-600 bg-white hover:bg-red-50 px-4 py-2 rounded-lg border border-gray-300 transition-colors shadow-sm">
          <RotateCcw size={16} /><span>Nueva / Limpiar</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 flex-1 overflow-auto pb-24">
        {/* LEFT COLUMNS (Client + Items) */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* 1. CLIENT CARD */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-gray-900 flex items-center">1. CLIENTE <span className="text-xs font-normal text-gray-500 ml-2">(Opcional)</span></h3>
              <button onClick={() => { setClientForm({ nombre: '', apellido: '', email: '', dni: '', direccion: '', telefono: '', localidad: '' }); setShowNewClient(!showNewClient); }} className="group flex items-center justify-center bg-slate-900 hover:bg-slate-800 text-white rounded-full px-5 py-2 transition-all shadow-md border border-slate-900 text-sm">
                {showNewClient ? <X size={16} className="mr-2"/> : <UserPlus size={16} className="mr-2"/>} <span className="font-bold">{showNewClient ? 'Cancelar' : 'Nuevo Cliente'}</span>
              </button>
            </div>
            
            {showNewClient ? (
              <div className="bg-gray-50 p-6 rounded-2xl border border-gray-200 shadow-inner">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <input placeholder="Nombre *" className={inputClass} value={clientForm.nombre} onChange={e => handleClientFormChange('nombre', e.target.value)} />
                  <input placeholder="Apellido" className={inputClass} value={clientForm.apellido} onChange={e => handleClientFormChange('apellido', e.target.value)} />
                  
                  {/* CASILLA DE EMAIL (RESTAURADA) */}
                  <input placeholder="Email" type="email" className={inputClass} value={clientForm.email} onChange={e => handleClientFormChange('email', e.target.value)} />
                  
                  <input placeholder="DNI" className={inputClass} value={clientForm.dni} onChange={e => handleClientFormChange('dni', e.target.value)} />
                  <input placeholder="Teléfono" className={inputClass} value={clientForm.telefono} onChange={e => handleClientFormChange('telefono', e.target.value)} />
                  <LocationAutocomplete className={inputClass} value={clientForm.localidad} onChange={(val) => handleClientFormChange('localidad', val)} placeholder="Localidad *" />
                  <button onClick={handleSaveClient} className="bg-green-600 text-white px-4 py-3 rounded-lg shadow-md hover:bg-green-700 w-full md:col-span-2 font-bold mt-2">Guardar Cliente</button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-3 text-gray-500" size={18}/>
                  <select className="w-full pl-10 p-3 border border-gray-400 rounded-lg focus:ring-2 focus:ring-slate-900 outline-none shadow-sm bg-white text-slate-900 font-bold" value={selectedClientId} onChange={e => setSelectedClientId(Number(e.target.value))}>
                    <option value={0} className="text-gray-500">Consumidor Final / Sin Cliente</option>
                    {clients.map(c => <option key={c.id} value={c.id}>{c.nombre} {c.apellido} - {c.localidad}</option>)}
                  </select>
                </div>
                {selectedClientId !== 0 && <button onClick={handleEditSelectedClient} className="bg-white border border-gray-300 text-gray-700 p-3 rounded-lg hover:bg-gray-50 shadow-sm"><Edit size={20} /></button>}
              </div>
            )}
          </div>

          {/* 2. ITEM ENTRY */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
            <h3 className="text-lg font-bold text-gray-900 mb-4">2. CARGA DE BASTIDOR</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
              <div>
                <label className={labelClass}>Forma</label>
                <select className={inputClass} value={itemForma} onChange={e => handleShapeChange(e.target.value as BastidorShape)}>
                  <option value={BastidorShape.STANDARD}>Estándar</option>
                  <option value={BastidorShape.BOX}>Cajón (Box)</option>
                  <option value={BastidorShape.CIRCULAR}>Circular (Línea Orbe)</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Lienzo</label>
                <select className={`${inputClass} ${isSpecialShape ? 'bg-gray-100 text-gray-500 cursor-not-allowed' : ''}`} value={itemTipo} onChange={e => setItemTipo(e.target.value as BastidorType)} disabled={isSpecialShape}>
                  {isSpecialShape ? <option value={BastidorType.PROFESSIONAL}>Profesional (Único)</option> : <><option value={BastidorType.CLASSIC}>Classic (360g)</option><option value={BastidorType.PROFESSIONAL}>Profesional (480g)</option></>}
                </select>
              </div>
              {isCircular ? (
                 <div className="md:col-span-2">
                    <label className={labelClass}>Diámetro (cm)</label>
                    <input type="number" className={inputClass} value={itemAncho} onChange={e => setItemAncho(e.target.value === '' ? '' : Number(e.target.value))} placeholder="20-120" />
                 </div>
              ) : (
                <>
                  <div><label className={labelClass}>Ancho (cm)</label><input type="number" className={inputClass} value={itemAncho} onChange={e => setItemAncho(e.target.value === '' ? '' : Number(e.target.value))} placeholder="0" /></div>
                  <div><label className={labelClass}>Alto (cm)</label><input type="number" className={inputClass} value={itemAlto} onChange={e => setItemAlto(e.target.value === '' ? '' : Number(e.target.value))} placeholder="0" /></div>
                </>
              )}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 items-end">
              <div><label className={labelClass}>Cantidad</label><input type="number" className={inputClass} value={itemCant} onChange={e => setItemCant(e.target.value === '' ? '' : Number(e.target.value))} placeholder="1"/></div>
              <div className="md:col-span-2"><label className={labelClass}>Precio Unitario (Lista) $</label><input type="number" className={`${inputClass} font-bold text-lg`} value={itemPrecio} onChange={e => setItemPrecio(e.target.value === '' ? '' : Number(e.target.value))} placeholder="0.00"/></div>
              <button onClick={handleAddItem} className="bg-slate-900 text-white hover:bg-slate-800 p-2.5 rounded-lg flex justify-center items-center font-bold shadow-md transition-all h-[46px] border border-slate-900"><Plus size={20} className="mr-1"/> AGREGAR</button>
            </div>
          </div>

          {/* ITEM LIST */}
          {items.length > 0 && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="p-4 bg-gray-50 border-b border-gray-200 flex justify-between items-center"><h4 className="font-bold text-gray-800">DETALLE DE ÍTEMS</h4><span className="text-xs text-gray-500 bg-white px-2 py-1 rounded-full border">{items.length} líneas</span></div>
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-100 text-gray-700 font-bold uppercase text-xs">
                  <tr><th className="p-3">Cant</th><th className="p-3">Detalle</th><th className="p-3 text-right">Unitario</th><th className="p-3 text-right">Subtotal</th><th className="p-3 text-right">Acciones</th></tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-800 bg-white">
                  {items.map(item => (
                    <tr key={item.id} className="hover:bg-blue-50 transition-colors">
                      <td className="p-3 font-bold text-center">{item.cantidad}</td>
                      <td className="p-3"><div className="font-bold">{item.tipo}</div><div className="text-xs text-gray-500">{item.forma === 'Circular' ? `Ø ${item.ancho} cm` : `${item.ancho}x${item.alto} cm`}</div></td>
                      <td className="p-3 text-right text-gray-600">${item.precioUnitario.toLocaleString()}</td>
                      <td className="p-3 text-right font-bold text-slate-900">${item.subtotal.toLocaleString()}</td>
                      <td className="p-3 text-right flex justify-end gap-1">
                          <button onClick={() => handleEditItem(item)} className="text-blue-600 hover:bg-blue-100 p-1.5 rounded" title="Editar"><Pencil size={16}/></button>
                          <button onClick={() => handleRemoveItem(item.id)} className="text-red-500 hover:bg-red-100 p-1.5 rounded" title="Eliminar"><Trash2 size={16}/></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: SUMMARY & PAYMENTS */}
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-xl shadow-lg border border-gray-200 sticky top-6">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-bold text-gray-900">RESUMEN</h3>
              <div className="text-xs text-gray-400 font-mono">{currentQuoteId > 0 ? `#${currentQuoteId}` : 'BORRADOR'}</div>
            </div>
            
            <div className="space-y-4 mb-2">
              <textarea className={`${inputClass} h-20 resize-none`} value={observations} onChange={e => setObservations(e.target.value)} placeholder="Observaciones..." />
              
              {/* PAYMENT TOGGLES */}
              <div 
                onClick={() => togglePaymentMode('cash')}
                className={`p-3 rounded-xl border-2 flex items-center justify-between cursor-pointer transition-all ${paymentMode === 'cash' ? 'bg-green-50 border-green-500 shadow-md' : 'bg-white border-gray-200 hover:bg-gray-50'}`}
              >
                  <div className="flex items-center gap-3">
                      <Banknote size={24} className={paymentMode === 'cash' ? 'text-green-600' : 'text-gray-400'}/>
                      <div>
                          <p className={`text-xs font-black uppercase tracking-wide ${paymentMode === 'cash' ? 'text-green-800' : 'text-gray-500'}`}>
                              Bonificación Pago Efectivo ({sysParams.strategy.bonificacionBase}%)
                          </p>
                          <p className="text-[10px] text-gray-500">Aplica descuento sobre precio de lista.</p>
                      </div>
                  </div>
                  <div className={`w-6 h-6 rounded flex items-center justify-center border-2 ${paymentMode === 'cash' ? 'bg-green-600 border-green-600 text-white' : 'border-gray-300'}`}>
                      {paymentMode === 'cash' && <Check size={16} strokeWidth={4}/>}
                  </div>
              </div>

              <div 
                onClick={() => togglePaymentMode('installments')}
                className={`p-3 rounded-xl border-2 flex flex-col cursor-pointer transition-all ${paymentMode === 'installments' ? 'bg-blue-50 border-blue-500 shadow-md' : 'bg-white border-gray-200 hover:bg-gray-50'}`}
              >
                  <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-3">
                          <CreditCard size={24} className={paymentMode === 'installments' ? 'text-blue-600' : 'text-gray-400'}/>
                          <div>
                              <p className={`text-xs font-black uppercase tracking-wide ${paymentMode === 'installments' ? 'text-blue-800' : 'text-gray-500'}`}>
                                  Plan Cuotas Sin Interés
                              </p>
                              {paymentMode !== 'installments' && <p className="text-[10px] text-gray-500">Consultar financiación</p>}
                          </div>
                      </div>
                      <div className={`w-6 h-6 rounded flex items-center justify-center border-2 ${paymentMode === 'installments' ? 'bg-blue-600 border-blue-600 text-white' : 'border-gray-300'}`}>
                          {paymentMode === 'installments' && <Check size={16} strokeWidth={4}/>}
                      </div>
                  </div>
                  
                  {/* Installment Options */}
                  {paymentMode === 'installments' && (
                      <div className="mt-3 pt-3 border-t border-blue-200 animate-slideDown">
                          <p className="text-[10px] text-blue-700 mb-2 font-bold uppercase">Seleccionar Cuotas:</p>
                          <div className="flex gap-2">
                              {[3, 6, 9, 12].map(num => (
                                  <button
                                    key={num}
                                    onClick={(e) => { e.stopPropagation(); setInstallments(num); }}
                                    className={`flex-1 py-1.5 rounded text-xs font-bold border ${installments === num ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-blue-600 border-blue-200 hover:bg-blue-50'}`}
                                  >
                                      {num}
                                  </button>
                              ))}
                          </div>
                      </div>
                  )}
              </div>

              {/* FINANCIALS BREAKDOWN */}
              <div className="bg-gray-50 rounded-xl p-3 border border-gray-200 space-y-2 mt-4">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-600 font-medium">Subtotal (Lista)</span>
                    <span className="font-bold text-gray-900">${financials.subtotalList.toLocaleString()}</span>
                  </div>

                  {financials.bonusAmount > 0 && (
                      <div className={`flex justify-between items-center text-sm px-2 py-1 rounded ${paymentMode === 'cash' ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'}`}>
                        <span className="font-bold text-xs">{financials.bonusLabel}</span>
                        <span className="font-bold">-${financials.bonusAmount.toLocaleString()}</span>
                      </div>
                  )}

                  <div className="flex justify-between items-center text-sm pt-2 border-t border-gray-200/50">
                     <span className="text-gray-600">{getShippingLabel()}</span>
                     <div className="flex items-center">
                         <label className="flex items-center mr-2 cursor-pointer">
                             <input type="checkbox" checked={freeShipping} onChange={(e) => setFreeShipping(e.target.checked)} className="w-3 h-3 text-slate-900 rounded focus:ring-0 mr-1"/>
                             <span className="text-[10px] font-bold text-green-600 uppercase">Gratis</span>
                         </label>
                         {!freeShipping && (
                             <input 
                                type="number" 
                                className="w-20 p-1 border border-gray-300 rounded text-right bg-white text-slate-900 font-bold text-xs outline-none focus:ring-1 focus:ring-slate-900"
                                value={shipping === '' ? '' : shipping}
                                onChange={(e) => setShipping(e.target.value === '' ? '' : parseFloat(e.target.value))}
                                placeholder="0"
                             />
                         )}
                         {freeShipping && <span className="text-xs font-bold text-slate-900">$0</span>}
                     </div>
                  </div>

                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-600">Desc. Extra (%)</span>
                    <input 
                      type="number" 
                      className="w-16 p-1 border border-gray-300 rounded text-right bg-white text-slate-900 font-bold text-xs outline-none focus:ring-1 focus:ring-slate-900"
                      value={discount === '' ? '' : discount}
                      onChange={(e) => setDiscount(e.target.value === '' ? '' : parseFloat(e.target.value))}
                      placeholder="0"
                    />
                  </div>
              </div>

              {/* TOTAL */}
              <div className="bg-slate-900 text-white p-4 rounded-xl shadow-md mt-4">
                   <div className="flex justify-between items-center">
                     <span className="text-lg font-bold">TOTAL FINAL</span>
                     <span className="text-3xl font-black">${financials.finalTotal.toLocaleString()}</span>
                   </div>
                   {paymentMode === 'installments' && (
                       <div className="mt-3 pt-3 border-t border-slate-700">
                           <div className="flex justify-between items-center text-blue-300 text-xs font-bold uppercase mb-1">
                               <span>Plan {installments} Cuotas Sin Interés</span>
                               <span className="bg-blue-900 px-2 py-0.5 rounded text-[10px]">Bonif. {sysParams.strategy.bonificacionPromoCuotas}%</span>
                           </div>
                           <div className="flex justify-between items-end">
                               <span className="text-sm text-gray-400">{installments} pagos de</span>
                               <span className="text-xl font-bold text-blue-300">${(financials.finalTotal / installments).toLocaleString('es-AR', {maximumFractionDigits: 0})}</span>
                           </div>
                       </div>
                   )}
              </div>

              {/* Location Select */}
              <div className="border-t border-gray-100 pt-3">
                 <label className={`${labelClass} mb-2`}>Punto de Entrega</label>
                 <div className="flex gap-2">
                    <button onClick={() => setDeliveryLocation('Carlos Paz')} className={`flex-1 py-2 text-xs font-bold rounded border transition-all ${deliveryLocation === 'Carlos Paz' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-gray-600 hover:bg-gray-50'}`}>Carlos Paz</button>
                    <button onClick={() => setDeliveryLocation('Villa Devoto')} className={`flex-1 py-2 text-xs font-bold rounded border transition-all ${deliveryLocation === 'Villa Devoto' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-gray-600 hover:bg-gray-50'}`}>Devoto</button>
                    <button onClick={() => setDeliveryLocation('')} className={`flex-1 py-2 text-xs font-bold rounded border transition-all ${deliveryLocation === '' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-gray-600 hover:bg-gray-50'}`}>Otro</button>
                 </div>
              </div>
            </div>

            {/* ACTION BUTTONS */}
            <div className="flex flex-col gap-3 mt-6">
                <button onClick={() => handleSaveQuote(false)} className="w-full bg-slate-800 text-white py-3 rounded-lg flex items-center justify-center font-bold hover:bg-slate-900 transition-all shadow-md">
                    <Save size={18} className="mr-2" /> GUARDAR
                </button>
                <button onClick={() => handleSaveQuote(true)} className="w-full bg-white text-slate-800 py-3 rounded-lg flex items-center justify-center font-bold border border-slate-300 hover:bg-gray-50 transition-all shadow-sm">
                    <Printer size={18} className="mr-2" /> GUARDAR Y PDF
                </button>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
};

export default QuoteBuilder;
