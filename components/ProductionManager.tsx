
import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../services/db';
import { Quote, ProductionStatus, QuoteStatus } from '../types';
import { auth } from '../services/auth';
import { Package, Truck, CheckCircle2, Box, Clock, FileText, Check, Save, Copy, Search } from 'lucide-react';

const ProductionManager: React.FC = () => {
    const [quotes, setQuotes] = useState<Quote[]>([]);
    const [refresh, setRefresh] = useState(0);
    const [searchTerm, setSearchTerm] = useState('');
    const currentUser = auth.getUser();
    const currentUserRole = auth.getCurrentRole();
    
    // Local state for tracking inputs before save
    const [trackingInputs, setTrackingInputs] = useState<Record<number, string>>({});

    useEffect(() => {
        // Load only ACCEPTED quotes
        const all = db.getQuotes();
        const accepted = all.filter(q => q.estado === QuoteStatus.ACCEPTED);
        // Ensure they have a production status, default to QUEUED
        const normalized = accepted.map(q => ({
            ...q,
            productionStatus: q.productionStatus || ProductionStatus.QUEUED
        }));
        setQuotes(normalized);
        
        // Init tracking inputs
        const initialTracking: Record<number, string> = {};
        normalized.forEach(q => {
            if (q.trackingNumber) initialTracking[q.id] = q.trackingNumber;
        });
        setTrackingInputs(initialTracking);

    }, [refresh]);

    const handleStatusChange = (quoteId: number, newStatus: ProductionStatus) => {
        const quote = quotes.find(q => q.id === quoteId);
        if (!quote) return;

        const updatedQuote = { ...quote, productionStatus: newStatus };
        db.saveQuote(updatedQuote);
        setRefresh(prev => prev + 1);
    };

    const handleTrackingChange = (id: number, value: string) => {
        setTrackingInputs(prev => ({ ...prev, [id]: value }));
    };

    const saveTracking = (quoteId: number) => {
        const quote = quotes.find(q => q.id === quoteId);
        if (!quote) return;
        const val = trackingInputs[quoteId];
        const updatedQuote = { ...quote, trackingNumber: val };
        db.saveQuote(updatedQuote);
        alert("Número de seguimiento guardado.");
        setRefresh(prev => prev + 1);
    };

    const getClientName = (id: number) => {
        const client = db.getClientById(id);
        // CHANGE: Show (Sin Datos) instead of Cliente Eliminado
        return client ? `${client.nombre} ${client.apellido}` : '(Sin Datos)';
    };

    const isAllowedToChange = (current: ProductionStatus, target: ProductionStatus, quote: Quote): boolean => {
        // 1. Gerencia / Dueño / Admin: Full Access
        if (currentUserRole === 'Gerencia' || currentUserRole === 'Dueño' || currentUserRole === 'Administrativo') return true;

        // 2. Vendedor: Only allowed to mark AS DELIVERED and ONLY THEIR OWN QUOTES
        if (currentUserRole === 'Vendedor' || currentUserRole === 'Ventas Marketing') {
            const isOwner = quote.sellerId === currentUser?.email;
            const isSettingDelivered = target === ProductionStatus.DELIVERED;
            const canTransition = (current === ProductionStatus.DISPATCHED || current === ProductionStatus.READY_DISPATCH);
            
            return isOwner && isSettingDelivered && canTransition;
        }

        // 3. Taller / Embalaje / Depósito: Can manage the internal workflow (Queue -> Dispatch)
        if (['Logística', 'Embalaje', 'Depósito', 'Taller'].includes(currentUserRole)) {
            const workflow = [
                ProductionStatus.QUEUED,
                ProductionStatus.IN_PROGRESS,
                ProductionStatus.PACKED,
                ProductionStatus.READY_DISPATCH,
                ProductionStatus.DISPATCHED
            ];
            // Allow moving forward in the workflow
            const currIdx = workflow.indexOf(current);
            const targetIdx = workflow.indexOf(target);
            
            if (targetIdx > currIdx) return true; // Forward
            if (targetIdx === currIdx - 1) return true; // One step back (Correction)
            
            // Workshop usually cannot mark as Delivered (that's for seller/customer confirm), 
            // unless they are also logistics handling last mile.
            if (target === ProductionStatus.DELIVERED && currentUserRole === 'Logística') return true;
        }

        return false;
    };

    const canEditTracking = ['Gerencia', 'Dueño', 'Logística', 'Administrativo'].includes(currentUserRole);

    const steps = [
        { status: ProductionStatus.QUEUED, label: 'En Cola', icon: Clock, color: 'bg-gray-100 text-gray-600 border-gray-200' },
        { status: ProductionStatus.IN_PROGRESS, label: 'Producción', icon: Box, color: 'bg-blue-50 text-blue-600 border-blue-200' },
        { status: ProductionStatus.PACKED, label: 'Embalado', icon: Package, color: 'bg-purple-50 text-purple-600 border-purple-200' },
        { status: ProductionStatus.READY_DISPATCH, label: 'Listo Despacho', icon: CheckCircle2, color: 'bg-orange-50 text-orange-600 border-orange-200' },
        { status: ProductionStatus.DISPATCHED, label: 'En Viaje', icon: Truck, color: 'bg-indigo-50 text-indigo-600 border-indigo-200' },
        { status: ProductionStatus.DELIVERED, label: 'Entregado', icon: Check, color: 'bg-green-50 text-green-600 border-green-200' },
    ];

    // Filter Logic
    const filteredQuotes = useMemo(() => {
        if (!searchTerm) return quotes;
        const lowerTerm = searchTerm.toLowerCase();
        
        return quotes.filter(q => {
            const client = db.getClientById(q.clientId);
            const clientStr = client ? `${client.nombre} ${client.apellido} ${client.telefono}`.toLowerCase() : '';
            const idStr = q.id.toString();
            
            return idStr.includes(lowerTerm) || clientStr.includes(lowerTerm);
        });
    }, [quotes, searchTerm]);

    const groupedQuotes = useMemo(() => {
        const groups: Record<string, Quote[]> = {};
        Object.values(ProductionStatus).forEach(s => groups[s] = []);
        filteredQuotes.forEach(q => {
            if (groups[q.productionStatus!]) {
                groups[q.productionStatus!].push(q);
            }
        });
        return groups;
    }, [filteredQuotes]);

    return (
        <div className="flex flex-col h-[calc(100vh-140px)]">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <div>
                    <h2 className="text-3xl font-black text-slate-900 tracking-tight uppercase">
                        Taller & Producción
                    </h2>
                    <p className="text-gray-500 text-sm mt-1">Seguimiento del viaje del pedido.</p>
                </div>
                
                <div className="flex flex-col md:flex-row gap-3 items-center w-full md:w-auto">
                    <div className="relative w-full md:w-64">
                        <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
                        <input 
                            className="w-full pl-10 pr-4 py-2 border border-black bg-white text-black rounded-lg text-sm font-bold focus:outline-none focus:ring-1 focus:ring-black placeholder-gray-500"
                            placeholder="Buscar pedido, cliente..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <span className="px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-xs font-bold border border-gray-200 whitespace-nowrap">
                        Rol: {currentUserRole}
                    </span>
                </div>
            </div>

            <div className="flex-1 overflow-x-auto overflow-y-hidden pb-4 custom-scrollbar">
                <div className="flex h-full gap-6 min-w-max px-2">
                    {steps.map((step) => {
                        const items = groupedQuotes[step.status] || [];
                        
                        return (
                            <div key={step.status} className="w-80 flex flex-col h-full">
                                {/* COLUMN HEADER */}
                                <div className={`p-4 rounded-t-2xl border-t border-x border-b-0 flex justify-between items-center ${step.color.replace('bg-', 'bg-opacity-50 ')} bg-white`}>
                                    <div className="flex items-center gap-2">
                                        <step.icon size={18} />
                                        <h3 className="font-black text-sm uppercase">{step.label}</h3>
                                    </div>
                                    <span className="bg-white px-2 py-0.5 rounded-full text-xs font-bold shadow-sm border border-gray-100">
                                        {items.length}
                                    </span>
                                </div>

                                {/* COLUMN BODY */}
                                <div className="flex-1 bg-gray-50/50 border border-gray-200 rounded-b-2xl p-3 overflow-y-auto custom-scrollbar space-y-3">
                                    {items.map(quote => (
                                        <div key={quote.id} className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-all group relative">
                                            <div className="flex justify-between items-start mb-2">
                                                <span className="font-mono text-xs font-bold text-gray-400">#{quote.id}</span>
                                                <span className="text-[10px] font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                                                    {new Date(quote.fecha).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                                                </span>
                                            </div>
                                            <h4 className="font-bold text-slate-900 text-sm mb-1">{getClientName(quote.clientId)}</h4>
                                            <p className="text-xs text-gray-500 mb-3 flex items-center">
                                                <FileText size={10} className="mr-1"/> {quote.items.length} items
                                                <span className="mx-2">•</span>
                                                ${quote.total.toLocaleString()}
                                            </p>
                                            
                                            {quote.deliveryLocation && (
                                                <div className="mb-3 text-[10px] bg-yellow-50 text-yellow-700 px-2 py-1 rounded border border-yellow-100 font-bold truncate">
                                                    📍 {quote.deliveryLocation}
                                                </div>
                                            )}

                                            {/* TRACKING NUMBER INPUT (Only for DISPATCHED/DELIVERED) */}
                                            {(quote.productionStatus === ProductionStatus.DISPATCHED || quote.productionStatus === ProductionStatus.DELIVERED) && (
                                                <div className="mb-3 bg-indigo-50 border border-indigo-100 p-2 rounded-lg">
                                                    <label className="text-[9px] font-black text-indigo-800 uppercase block mb-1 flex items-center gap-1">
                                                        <Truck size={10}/> N° Seguimiento
                                                    </label>
                                                    <div className="flex gap-1">
                                                        {canEditTracking ? (
                                                            <>
                                                                <input 
                                                                    type="text"
                                                                    className="w-full text-[10px] p-1.5 border border-indigo-200 rounded bg-white font-mono text-slate-800 outline-none focus:ring-1 focus:ring-indigo-500"
                                                                    placeholder="Pegar código..."
                                                                    value={trackingInputs[quote.id] || ''}
                                                                    onChange={(e) => handleTrackingChange(quote.id, e.target.value)}
                                                                />
                                                                <button 
                                                                    onClick={() => saveTracking(quote.id)}
                                                                    className="bg-indigo-600 text-white p-1.5 rounded hover:bg-indigo-700 transition-colors"
                                                                    title="Guardar"
                                                                >
                                                                    <Save size={12}/>
                                                                </button>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <div className="w-full text-[10px] p-1.5 border border-indigo-200 rounded bg-white font-mono text-slate-800 truncate select-all h-[26px]">
                                                                    {trackingInputs[quote.id] || 'Pendiente de carga'}
                                                                </div>
                                                                {trackingInputs[quote.id] && (
                                                                    <button 
                                                                        onClick={() => {
                                                                            navigator.clipboard.writeText(trackingInputs[quote.id]);
                                                                            alert("Copiado al portapapeles");
                                                                        }}
                                                                        className="bg-white text-indigo-600 border border-indigo-200 p-1.5 rounded hover:bg-indigo-50 transition-colors"
                                                                        title="Copiar"
                                                                    >
                                                                        <Copy size={12}/>
                                                                    </button>
                                                                )}
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            )}

                                            {/* ACTIONS (Status Change) */}
                                            <div className="flex flex-wrap gap-1 mt-2 border-t border-gray-100 pt-2 opacity-100 transition-opacity">
                                                {steps.map(s => {
                                                    // Don't show current status button
                                                    if (s.status === step.status) return null;
                                                    
                                                    // Check Permissions
                                                    if (!isAllowedToChange(step.status, s.status, quote)) return null;

                                                    // Logic to determine "next" logic for button styling
                                                    const isNext = steps.findIndex(x => x.status === s.status) === steps.findIndex(x => x.status === step.status) + 1;

                                                    return (
                                                        <button
                                                            key={s.status}
                                                            onClick={() => handleStatusChange(quote.id, s.status)}
                                                            className={`text-[9px] font-bold uppercase px-2 py-1.5 rounded flex-1 border transition-colors ${
                                                                isNext 
                                                                ? 'bg-slate-900 text-white hover:bg-slate-800 border-slate-900' 
                                                                : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                                                            }`}
                                                            title={`Mover a ${s.label}`}
                                                        >
                                                            {s.label}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                    {items.length === 0 && (
                                        <div className="h-24 flex items-center justify-center text-gray-300 text-xs font-bold border-2 border-dashed border-gray-200 rounded-xl">
                                            Vacío
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export default ProductionManager;
