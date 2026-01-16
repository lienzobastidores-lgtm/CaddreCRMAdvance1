
import React, { useState, useEffect } from 'react';
import { db } from '../services/db';
import { CostReference, SystemParameters } from '../types';
import { Save, DollarSign, Trash2, Edit, X, Info, Settings, Tag, Briefcase, Calculator } from 'lucide-react';

const ParametersManager: React.FC = () => {
    // --- GLOBAL PARAMETERS STATE ---
    const [params, setParams] = useState<SystemParameters>(db.getParameters());

    // --- ESTADO CALCULADORA MANUAL ---
    const [width, setWidth] = useState<number | ''>('');
    const [height, setHeight] = useState<number | ''>('');
    const [linea, setLinea] = useState<string>('Classic');
    
    const [costProvider, setCostProvider] = useState<number | ''>('');
    const [costExtra, setCostExtra] = useState<number | ''>(''); 
    
    // NEW FIELDS FOR CALCULATOR
    const [listPrice, setListPrice] = useState<number | ''>(''); // Precio de Lista (Estrategia)
    const [cashPrice, setCashPrice] = useState<number | ''>(''); // Precio Contado (Bonificado)
    
    // --- EDICIÓN ---
    const [editingId, setEditingId] = useState<string | null>(null);

    // --- HISTORIAL DE REFERENCIAS GUARDADAS ---
    const [savedRefs, setSavedRefs] = useState<CostReference[]>([]);
    const [refresh, setRefresh] = useState(0);

    useEffect(() => {
        // Force refresh to ensure sanitized data is loaded
        setSavedRefs(db.getCostReferences());
        setParams(db.getParameters());
    }, [refresh]);

    const handleSaveParams = () => {
        db.saveParameters(params);
        alert("Configuración de sistema guardada.");
    };

    const handleSaveReference = () => {
        if (!width || !height || !costProvider || !cashPrice) { // Changed price validation to cashPrice (the real selling price)
            alert("Complete medidas, costo proveedor y precio contado.");
            return;
        }

        const newRef: CostReference = {
            id: editingId || Date.now().toString(),
            width: Number(width),
            height: Number(height),
            linea: linea,
            costoProveedor: Number(costProvider),
            costoExtra: Number(costExtra) || 0,
            precioVenta: Number(cashPrice), // Storing the Cash Price as the main price reference for consistency
            updatedAt: new Date().toISOString()
        };

        if (editingId) {
            db.updateCostReference(newRef);
            alert("Referencia actualizada correctamente.");
        } else {
            db.saveCostReference(newRef);
            alert("Referencia de costo guardada correctamente.");
        }
        
        handleCancelEdit(); // Clears form
        setRefresh(prev => prev + 1);
    };

    const handleDeleteRef = (id: string) => {
        db.deleteCostReference(id);
        setSavedRefs(prev => prev.filter(r => r.id !== id));
        if (editingId === id) handleCancelEdit();
    };

    const handleEditRef = (ref: CostReference) => {
        setWidth(ref.width);
        setHeight(ref.height);
        setLinea(ref.linea);
        setCostProvider(ref.costoProveedor);
        setCostExtra(ref.costoExtra);
        // We assume stored 'precioVenta' maps to Cash Price in this new context
        setCashPrice(ref.precioVenta); 
        // List Price isn't stored in old model, set as derived or empty
        setListPrice(''); 
        setEditingId(ref.id);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleCancelEdit = () => {
        setWidth('');
        setHeight('');
        setCostProvider('');
        setCostExtra('');
        setListPrice('');
        setCashPrice('');
        setEditingId(null);
    };

    // --- ESTILOS VISUALES ---
    const inputWrapperClass = "flex items-center border-2 border-black bg-white rounded-2xl overflow-hidden transition-all duration-200 hover:shadow-md focus-within:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] focus-within:-translate-y-1";
    const inputClass = "w-full p-3 font-bold text-lg outline-none bg-transparent text-black placeholder-gray-300";
    const labelClass = "block text-xs font-black text-gray-500 uppercase mb-2 ml-1 tracking-wider";
    const sectionTitleClass = "text-2xl font-black text-slate-900 mb-6 flex items-center gap-3 uppercase tracking-tight";
    
    // --- LÓGICA DE VALIDACIÓN ---
    const hasValidInputs = 
        Number(width) > 0 && 
        Number(height) > 0 && 
        Number(costProvider) > 0 && 
        Number(cashPrice) > 0;

    // --- LÓGICA DE CÁLCULO DE RENTABILIDAD ---
    const calculateProfitability = () => {
        const cProv = Number(costProvider) || 0;
        const cExt = Number(costExtra) || 0; 
        const pSale = Number(cashPrice) || 0; // Use CASH PRICE as basis for real profitability

        let totalCost = cProv + cExt;
        
        // Add Fiscal Impact if Active
        let taxAmount = 0;
        if (params.fiscal.active) {
            // Taxes are usually on the Sale Price
            const taxRate = (params.fiscal.iva + params.fiscal.iibb) / 100;
            taxAmount = pSale * taxRate; // Direct tax burden estimation on revenue
        }

        const finalCost = totalCost + taxAmount;
        
        if (pSale === 0) return { profit: 0, margin: 0, totalCost: finalCost, taxAmount };

        const profit = pSale - finalCost;
        const margin = (profit / pSale) * 100;

        return { profit, margin, totalCost: finalCost, taxAmount };
    };

    const result = calculateProfitability();
    
    // Rounding Helper (Hundreds)
    const roundToHundreds = (val: number) => Math.round(val / 100) * 100;

    // --- EFFECTS FOR AUTO CALCULATION ---
    // If List Price changes, suggest Cash Price based on Strategy Base Bonus
    useEffect(() => {
        if (listPrice && params.strategy.bonificacionBase > 0 && !editingId) {
            // Only suggest if not editing existing
            const discount = Number(listPrice) * (params.strategy.bonificacionBase / 100);
            setCashPrice(roundToHundreds(Number(listPrice) - discount));
        }
    }, [listPrice]);

    let alertContainerClass = "bg-gray-50 text-gray-400 border-2 border-gray-200";
    let alertTextClass = "text-gray-400";
    let alertLabel = "COMPLETAR DATOS";
    
    if (hasValidInputs) {
        if (result.margin < 20) {
            alertContainerClass = "bg-red-500 border-2 border-red-600 shadow-red-200"; 
            alertTextClass = "text-white";
            alertLabel = "CRÍTICA (< 20%)";
        } else if (result.margin < 30) {
            alertContainerClass = "bg-orange-400 border-2 border-orange-500 shadow-orange-200"; 
            alertTextClass = "text-white";
            alertLabel = "MEDIA (20-30%)";
        } else {
            alertContainerClass = "bg-green-500 border-2 border-green-600 shadow-green-200"; 
            alertTextClass = "text-white";
            alertLabel = "OPTIMA (> 30%)";
        }
    }

    return (
        <div className="max-w-6xl mx-auto pb-20 p-4">
            
            <div className="flex flex-col md:flex-row justify-between items-center mb-8 pb-4">
                <div>
                    <h2 className="text-4xl font-black text-slate-900 tracking-tighter uppercase">
                        Rentabilidad <span className="text-blue-600">Calculada</span>
                    </h2>
                    <p className="text-gray-500 font-medium">Calculadora de costos y configuración del sistema.</p>
                </div>
            </div>

            {/* --- STRATEGY & FISCAL CONFIG --- */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
                {/* COMMERCIAL STRATEGY */}
                <div className="bg-[#064e3b] rounded-[2rem] p-6 text-white shadow-xl relative overflow-hidden">
                    <div className="flex justify-between items-center mb-6">
                        <h3 className="font-bold text-sm uppercase tracking-widest flex items-center gap-2 text-emerald-100">
                            <Tag size={18}/> Estrategia Comercial
                        </h3>
                        {/* TOGGLE SWITCH */}
                        <div className="flex items-center gap-2">
                            <span className={`text-[10px] font-bold uppercase ${params.strategy.active ? 'text-emerald-300' : 'text-gray-400'}`}>
                                {params.strategy.active ? 'ACTIVO' : 'INACTIVO'}
                            </span>
                            <div 
                                onClick={() => setParams({...params, strategy: {...params.strategy, active: !params.strategy.active}})}
                                className={`w-10 h-5 rounded-full cursor-pointer relative transition-colors ${params.strategy.active ? 'bg-emerald-500' : 'bg-gray-600'}`}
                            >
                                <div className={`w-3 h-3 bg-white rounded-full absolute top-1 transition-all ${params.strategy.active ? 'left-6' : 'left-1'}`}></div>
                            </div>
                        </div>
                    </div>

                    <div className={`grid grid-cols-2 gap-4 transition-opacity ${params.strategy.active ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
                        <div>
                            <label className="text-[10px] font-bold text-emerald-200 uppercase mb-1 block">Bonif. Base (%)</label>
                            <div className="bg-white border border-emerald-700 rounded-xl px-3 py-2 flex items-center">
                                <input 
                                    className="bg-transparent text-slate-900 font-black w-full outline-none text-lg"
                                    type="number"
                                    value={params.strategy.bonificacionBase}
                                    onChange={(e) => setParams({...params, strategy: {...params.strategy, bonificacionBase: Number(e.target.value)}})}
                                />
                                <span className="text-emerald-600 font-bold">%</span>
                            </div>
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-emerald-200 uppercase mb-1 block">Bonificación Promo Cuotas (%)</label>
                            <div className="bg-white border border-emerald-700 rounded-xl px-3 py-2 flex items-center">
                                <input 
                                    className="bg-transparent text-slate-900 font-black w-full outline-none text-lg"
                                    type="number"
                                    value={params.strategy.bonificacionPromoCuotas}
                                    onChange={(e) => setParams({...params, strategy: {...params.strategy, bonificacionPromoCuotas: Number(e.target.value)}})}
                                />
                                <span className="text-emerald-600 font-bold text-xs">OFF</span>
                            </div>
                        </div>
                    </div>
                    <p className="text-emerald-300 text-[10px] mt-4 italic">
                        * Se aplica automáticamente al "Plan Cuotas" en Presupuestos.
                        <br/>Estos valores afectan el precio sugerido y la rentabilidad neta.
                    </p>
                    <button 
                        onClick={handleSaveParams}
                        className="w-full bg-emerald-500 hover:bg-emerald-400 text-white font-bold py-3 rounded-xl mt-4 transition-colors shadow-lg"
                    >
                        Guardar Estrategia
                    </button>
                </div>

                {/* FISCAL CONFIG */}
                <div className="bg-[#0f172a] rounded-[2rem] p-6 text-white shadow-xl relative overflow-hidden">
                    <div className="flex justify-between items-center mb-6">
                        <h3 className="font-bold text-sm uppercase tracking-widest flex items-center gap-2 text-slate-300">
                            <Settings size={18}/> Configuración Fiscal
                        </h3>
                        {/* TOGGLE SWITCH */}
                        <div className="flex items-center gap-2">
                            <span className={`text-[10px] font-bold uppercase ${params.fiscal.active ? 'text-blue-400' : 'text-gray-500'}`}>
                                {params.fiscal.active ? 'ACTIVO' : 'INACTIVO'}
                            </span>
                            <div 
                                onClick={() => setParams({...params, fiscal: {...params.fiscal, active: !params.fiscal.active}})}
                                className={`w-10 h-5 rounded-full cursor-pointer relative transition-colors ${params.fiscal.active ? 'bg-blue-600' : 'bg-gray-600'}`}
                            >
                                <div className={`w-3 h-3 bg-white rounded-full absolute top-1 transition-all ${params.fiscal.active ? 'left-6' : 'left-1'}`}></div>
                            </div>
                        </div>
                    </div>
                    
                    <div className={`grid grid-cols-3 gap-4 transition-opacity ${params.fiscal.active ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
                        <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">IVA (%)</label>
                            <div className="bg-white border border-slate-700 rounded-xl px-3 py-2 flex items-center">
                                <input 
                                    className="bg-transparent text-slate-900 font-black w-full outline-none text-lg"
                                    type="number"
                                    value={params.fiscal.iva}
                                    onChange={(e) => setParams({...params, fiscal: {...params.fiscal, iva: Number(e.target.value)}})}
                                />
                            </div>
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">IIBB (%)</label>
                            <div className="bg-white border border-slate-700 rounded-xl px-3 py-2 flex items-center">
                                <input 
                                    className="bg-transparent text-slate-900 font-black w-full outline-none text-lg"
                                    type="number"
                                    value={params.fiscal.iibb}
                                    onChange={(e) => setParams({...params, fiscal: {...params.fiscal, iibb: Number(e.target.value)}})}
                                />
                            </div>
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Costo Tarjeta (%)</label>
                            <div className="bg-white border border-slate-700 rounded-xl px-3 py-2 flex items-center">
                                <input 
                                    className="bg-transparent text-slate-900 font-black w-full outline-none text-lg"
                                    type="number"
                                    value={params.fiscal.costoTarjeta}
                                    onChange={(e) => setParams({...params, fiscal: {...params.fiscal, costoTarjeta: Number(e.target.value)}})}
                                />
                            </div>
                        </div>
                    </div>
                    <p className="text-slate-500 text-[10px] mt-4 italic">Impuestos que se deducen automáticamente de la ganancia cuando se activan.</p>
                    <button 
                        onClick={handleSaveParams}
                        className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl mt-4 transition-colors shadow-lg"
                    >
                        Guardar Fiscal
                    </button>
                </div>
            </div>

            {/* SECCIÓN CALCULADORA MANUAL */}
            <div className={`p-6 md:p-8 rounded-[2rem] shadow-xl border relative overflow-hidden mb-10 transition-colors duration-300 ${editingId ? 'bg-blue-50 border-blue-200' : 'bg-white border-gray-100'}`}>
                <div className="flex justify-between items-start mb-6">
                    <h3 className={sectionTitleClass}>
                        <DollarSign className="text-slate-900"/> {editingId ? 'Editando Referencia' : 'Calculadora Manual'}
                    </h3>
                    {editingId && (
                        <button 
                            type="button"
                            onClick={handleCancelEdit}
                            className="bg-gray-200 hover:bg-gray-300 text-gray-600 px-4 py-2 rounded-xl font-bold text-xs uppercase flex items-center gap-2"
                        >
                            <X size={16}/> Cancelar
                        </button>
                    )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                    {/* LEFT: INPUTS MANUALES */}
                    <div className="space-y-6">
                        
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className={labelClass}>Ancho (cm)</label>
                                <div className={inputWrapperClass}>
                                    <input 
                                        type="number" 
                                        className={inputClass}
                                        value={width}
                                        onChange={e => setWidth(e.target.value === '' ? '' : Number(e.target.value))}
                                        placeholder="0"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className={labelClass}>Alto (cm)</label>
                                <div className={inputWrapperClass}>
                                    <input 
                                        type="number" 
                                        className={inputClass}
                                        value={height}
                                        onChange={e => setHeight(e.target.value === '' ? '' : Number(e.target.value))}
                                        placeholder="0"
                                    />
                                </div>
                            </div>
                        </div>

                        <div>
                            <label className={labelClass}>Línea / Modelo</label>
                            <div className={inputWrapperClass}>
                                <select 
                                    className={inputClass}
                                    value={linea}
                                    onChange={e => setLinea(e.target.value)}
                                >
                                    <option value="Classic">Línea Classic</option>
                                    <option value="Profesional">Línea Profesional</option>
                                    <option value="Box">Línea Box</option>
                                    <option value="Orbe">Línea Orbe</option>
                                </select>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className={labelClass}>Costo Proveedor ($)</label>
                                <div className={`${inputWrapperClass} border-red-900/20`}>
                                    <span className="pl-4 font-bold text-lg text-red-400">$</span>
                                    <input 
                                        type="number" 
                                        className={inputClass}
                                        value={costProvider}
                                        onChange={e => setCostProvider(e.target.value === '' ? '' : Number(e.target.value))}
                                        placeholder="0"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className={labelClass}>Costo Extra ($)</label>
                                <div className={`${inputWrapperClass} border-red-900/20`}>
                                    <span className="pl-4 font-bold text-lg text-red-400">$</span>
                                    <input 
                                        type="number" 
                                        className={inputClass}
                                        value={costExtra}
                                        onChange={e => setCostExtra(e.target.value === '' ? '' : Number(e.target.value))}
                                        placeholder="0"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* NEW PRICING INPUTS */}
                        <div className="bg-blue-50/50 p-4 rounded-2xl border border-blue-100">
                             <div className="mb-4">
                                <label className="text-xs font-bold text-blue-800 uppercase mb-1 block">Precio de Lista (Estrategia) $</label>
                                <div className={`flex items-center border-2 border-blue-500 bg-white rounded-xl overflow-hidden`}>
                                    <span className="pl-4 font-bold text-lg text-blue-500">$</span>
                                    <input 
                                        type="number" 
                                        className={`${inputClass} text-blue-900`}
                                        value={listPrice}
                                        onChange={e => setListPrice(e.target.value === '' ? '' : Number(e.target.value))}
                                        placeholder="0 (Para Tarjeta)"
                                    />
                                </div>
                             </div>

                             <div>
                                <label className="text-xs font-bold text-green-800 uppercase mb-1 block">Precio Contado (Bonificado) $</label>
                                <div className={`flex items-center border-2 border-green-500 bg-white rounded-xl overflow-hidden`}>
                                    <span className="pl-4 font-bold text-lg text-green-500">$</span>
                                    <input 
                                        type="number" 
                                        className={`${inputClass} text-green-900`}
                                        value={cashPrice}
                                        onChange={e => setCashPrice(e.target.value === '' ? '' : Number(e.target.value))}
                                        placeholder="0 (Exacto)"
                                    />
                                </div>
                             </div>
                        </div>
                    </div>

                    {/* RIGHT: RESULT BOX */}
                    <div className="flex flex-col justify-between h-full">
                        
                        {hasValidInputs ? (
                            <div className="bg-gray-50 rounded-3xl p-6 border border-gray-100 h-full animate-fadeIn">
                                {/* MARGEN PRINCIPAL */}
                                <div className={`p-6 text-center rounded-[2rem] shadow-xl transition-all duration-500 mb-6 ${alertContainerClass}`}>
                                    <div className="flex justify-between items-center mb-2 px-2">
                                        <p className={`font-black text-xs uppercase opacity-80 tracking-widest ${alertTextClass}`}>Rentabilidad Real</p>
                                        {params.fiscal.active && <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded text-white font-bold uppercase">Fiscal Activo</span>}
                                    </div>
                                    <p className={`text-5xl md:text-6xl font-black leading-none mb-2 tracking-tighter ${alertTextClass}`}>
                                        {result.margin.toFixed(1)}%
                                    </p>
                                    <div className={`text-xs font-bold bg-white/20 backdrop-blur-sm px-4 py-1 rounded-full inline-block uppercase tracking-widest ${alertTextClass}`}>
                                        {alertLabel}
                                    </div>
                                </div>
                                
                                {/* DETALLES DE EQUILIBRIO */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="bg-white p-3 rounded-xl border border-gray-200">
                                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">Ganancia Neta</p>
                                        <p className={`text-xl font-black ${result.profit > 0 ? 'text-green-600' : 'text-gray-800'}`}>
                                            ${result.profit.toLocaleString()}
                                        </p>
                                    </div>
                                    <div className="bg-white p-3 rounded-xl border border-gray-200">
                                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">Costo Total</p>
                                        <p className="text-xl font-black text-red-400">
                                            ${result.totalCost.toLocaleString()}
                                        </p>
                                    </div>
                                </div>

                                {/* EXPLICACIÓN CLARA DEL DESCUENTO */}
                                <div className="mt-4 bg-blue-50 p-4 rounded-xl border border-blue-100 flex items-start gap-3">
                                    <Info size={20} className="text-blue-500 mt-0.5 shrink-0"/>
                                    <div>
                                        <p className="text-xs text-blue-800 font-bold uppercase mb-1">Punto de Equilibrio</p>
                                        <p className="text-xs text-blue-700 leading-relaxed">
                                            Tu descuento máximo posible es del <span className="font-black">{result.margin.toFixed(1)}%</span>. 
                                            {params.fiscal.active && " Incluye descuentos por carga fiscal."}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            // ESTADO DE ESPERA / PLACEHOLDER
                            <div className="bg-gray-50 rounded-3xl p-6 border-2 border-dashed border-gray-200 h-full flex flex-col items-center justify-center text-center opacity-60">
                                <div className="bg-white p-4 rounded-full mb-4 shadow-sm">
                                    <Calculator size={40} className="text-gray-300"/>
                                </div>
                                <p className="text-sm font-bold text-gray-400 uppercase tracking-widest">Análisis de Rentabilidad</p>
                                <p className="text-xs text-gray-400 mt-2 max-w-[200px] leading-relaxed">
                                    Complete <span className="font-bold">Medidas</span>, <span className="font-bold">Costos</span> y <span className="font-bold">Precios</span> para ver los resultados.
                                </p>
                            </div>
                        )}

                        <button 
                            type="button"
                            onClick={handleSaveReference}
                            disabled={!hasValidInputs}
                            className={`w-full py-4 rounded-xl font-bold uppercase tracking-widest text-white shadow-lg mt-6 flex items-center justify-center gap-2 transition-all ${
                                !hasValidInputs 
                                ? 'bg-gray-300 cursor-not-allowed' 
                                : editingId ? 'bg-blue-600 hover:bg-blue-700' : 'bg-black hover:bg-slate-800'
                            }`}
                        >
                            <Save size={18}/> {editingId ? 'ACTUALIZAR REFERENCIA' : 'GUARDAR REFERENCIA'}
                        </button>
                    </div>
                </div>
            </div>

            {/* TABLA DE REFERENCIAS GUARDADAS */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="bg-black text-white p-4 font-bold uppercase text-sm flex justify-between items-center">
                    <span>Referencias de Costo Guardadas</span>
                    <span className="text-xs opacity-60">Se usan para consultar rápido</span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-gray-100 text-gray-600 font-bold uppercase text-xs">
                            <tr>
                                <th className="p-4">Medida</th>
                                <th className="p-4">Línea</th>
                                <th className="p-4 text-right">Costo Total</th>
                                <th className="p-4 text-right">Precio Venta (Contado)</th>
                                <th className="p-4 text-center">Rentabilidad</th>
                                <th className="p-4 text-center">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {savedRefs.map(ref => {
                                // Simplified calc for table display (without dynamic tax switch)
                                const totalC = ref.costoProveedor + ref.costoExtra;
                                const prof = ref.precioVenta - totalC;
                                const marg = ref.precioVenta > 0 ? (prof / ref.precioVenta) * 100 : 0;
                                const isEditing = editingId === ref.id;

                                return (
                                    <tr key={ref.id} className={`transition-colors ${isEditing ? 'bg-blue-50 border-l-4 border-blue-500' : 'hover:bg-gray-50'}`}>
                                        <td className="p-4 font-bold text-slate-900">{ref.width} x {ref.height} cm</td>
                                        <td className="p-4 text-gray-500">{ref.linea}</td>
                                        <td className="p-4 text-right text-red-400">${totalC.toLocaleString()}</td>
                                        <td className="p-4 text-right font-bold text-slate-900">${ref.precioVenta.toLocaleString()}</td>
                                        <td className="p-4 text-center">
                                            <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                                                marg < 20 ? 'bg-red-100 text-red-700' : marg < 30 ? 'bg-orange-100 text-orange-700' : 'bg-green-100 text-green-700'
                                            }`}>
                                                {marg.toFixed(1)}%
                                            </span>
                                        </td>
                                        <td className="p-4 text-center flex justify-center gap-2">
                                            <button 
                                                type="button"
                                                onClick={() => handleEditRef(ref)}
                                                className={`p-2 rounded-lg transition-colors ${isEditing ? 'bg-blue-600 text-white shadow-md' : 'bg-blue-50 text-blue-600 hover:bg-blue-100'}`}
                                                title="Editar"
                                            >
                                                <Edit size={16}/>
                                            </button>
                                            
                                            <button 
                                                type="button"
                                                onClick={() => handleDeleteRef(ref.id)}
                                                className="px-3 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors cursor-pointer border border-red-800 font-bold text-xs uppercase shadow-md flex items-center gap-1 active:scale-95"
                                                title="Eliminar esta referencia"
                                            >
                                                <X size={14} strokeWidth={3}/> BORRAR
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                            {savedRefs.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="p-8 text-center text-gray-400">
                                        No hay referencias guardadas.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

        </div>
    );
};

export default ParametersManager;
