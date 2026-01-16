
import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../services/db';
import { StockMovement } from '../types';
import { Package, Trash2, Plus, Calendar, ArrowDown, ArrowUp, Download, CheckSquare, Square, AlertCircle, Search } from 'lucide-react';
import { generateStockReport } from '../services/pdfGenerator';

const StockManager: React.FC = () => {
    const [activeTab, setActiveTab] = useState<'movements' | 'inventory'>('movements');
    const [movements, setMovements] = useState<StockMovement[]>([]);
    const [refresh, setRefresh] = useState(0);

    // Helper to get local date string YYYY-MM-DD
    const getLocalDate = () => {
        const d = new Date();
        const offset = d.getTimezoneOffset();
        const local = new Date(d.getTime() - (offset*60*1000));
        return local.toISOString().split('T')[0];
    };

    // FORM STATE
    const [width, setWidth] = useState<number | ''>('');
    const [height, setHeight] = useState<number | ''>('');
    const [quantity, setQuantity] = useState<number | ''>('');
    const [type, setType] = useState<'IN' | 'OUT'>('IN');
    const [date, setDate] = useState(getLocalDate());

    // INVENTORY SELECTION STATE
    const [selectedDims, setSelectedDims] = useState<string[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    
    // MOVEMENT HISTORY SEARCH STATE
    const [movementSearchTerm, setMovementSearchTerm] = useState('');

    useEffect(() => {
        setMovements(db.getStockMovements());
    }, [refresh]);

    const handleAddMovement = () => {
        if (!width || !height || !quantity) {
            alert("Complete medidas y cantidad.");
            return;
        }

        const newMov: StockMovement = {
            id: Date.now().toString(),
            date: date,
            width: Number(width),
            height: Number(height),
            quantity: Number(quantity),
            type: type
        };

        db.addStockMovement(newMov);
        setQuantity(''); 
        setRefresh(prev => prev + 1);
    };

    const handleDelete = (id: string) => {
        if(confirm("¿Eliminar este movimiento?")) {
            db.deleteStockMovement(id);
            setRefresh(prev => prev + 1);
        }
    };

    // CALCULATE CURRENT STOCK PER DIMENSION
    const stockByDimension = useMemo(() => {
        const inventory: Record<string, number> = {};
        
        movements.forEach(m => {
            const key = `${m.width}x${m.height}`;
            if (!inventory[key]) inventory[key] = 0;
            
            if (m.type === 'IN') {
                inventory[key] += m.quantity;
            } else {
                inventory[key] -= m.quantity;
            }
        });

        // Convert to array and Sort
        return Object.entries(inventory)
            .map(([dim, qty]) => ({ dim, qty }))
            .sort((a,b) => b.qty - a.qty);
    }, [movements]);

    // FILTERED STOCK FOR INVENTORY TABLE
    const filteredStock = useMemo(() => {
        if (!searchTerm) return stockByDimension;
        return stockByDimension.filter(i => i.dim.includes(searchTerm));
    }, [stockByDimension, searchTerm]);

    // FILTERED MOVEMENTS FOR HISTORY TABLE
    const filteredMovements = useMemo(() => {
        if (!movementSearchTerm) return movements;
        const term = movementSearchTerm.toLowerCase();
        return movements.filter(m => {
            const dimStr = `${m.width}x${m.height}`;
            const typeStr = m.type === 'IN' ? 'ingreso' : 'salida';
            return dimStr.includes(term) || typeStr.includes(term) || m.date.includes(term);
        });
    }, [movements, movementSearchTerm]);

    // SELECTION HANDLERS
    const toggleSelectDim = (dim: string) => {
        setSelectedDims(prev => prev.includes(dim) ? prev.filter(d => d !== dim) : [...prev, dim]);
    };

    const toggleSelectAll = () => {
        if (selectedDims.length === filteredStock.length) {
            setSelectedDims([]);
        } else {
            setSelectedDims(filteredStock.map(i => i.dim));
        }
    };

    const handleDownloadReport = () => {
        const itemsToExport = selectedDims.length > 0
            ? stockByDimension.filter(i => selectedDims.includes(i.dim))
            : stockByDimension; // If nothing selected, export all (or you can force selection)
        
        if (itemsToExport.length === 0) return alert("No hay datos para exportar.");
        
        generateStockReport(itemsToExport);
    };

    const formatDateDisplay = (dateStr: string) => {
        if(!dateStr) return '-';
        const [y, m, d] = dateStr.split('-');
        return `${d}/${m}/${y}`;
    };

    // UI CLASSES
    const inputWrapperClass = "flex items-center border-2 border-black bg-white rounded-xl overflow-hidden px-3 transition-all focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-black";
    const inputClass = "w-full p-3 font-bold outline-none bg-transparent text-black placeholder-gray-400 text-lg";
    const labelClass = "block text-xs font-black text-gray-500 uppercase mb-2 ml-1 tracking-wider";

    return (
        <div className="max-w-6xl mx-auto pb-20 p-4 h-[calc(100vh-140px)] flex flex-col">
             
             {/* HEADER */}
             <div className="flex flex-col md:flex-row justify-between items-center mb-6">
                <div>
                    <h2 className="text-4xl font-black text-slate-900 tracking-tighter uppercase">
                        Control de <span className="text-blue-600">Stock</span>
                    </h2>
                    <p className="text-gray-500 font-medium text-sm mt-1">Administra tu inventario de bastidores.</p>
                </div>
            </div>

            {/* TAB NAVIGATION */}
            <div className="flex bg-gray-100 p-1 rounded-2xl mb-6 w-full md:w-fit self-start">
                <button
                    onClick={() => setActiveTab('movements')}
                    className={`px-6 py-2 rounded-xl text-sm font-bold uppercase tracking-wide transition-all ${
                        activeTab === 'movements' 
                        ? 'bg-black text-white shadow-md' 
                        : 'text-gray-500 hover:text-black hover:bg-white'
                    }`}
                >
                    Registrar Movimientos
                </button>
                <button
                    onClick={() => setActiveTab('inventory')}
                    className={`px-6 py-2 rounded-xl text-sm font-bold uppercase tracking-wide transition-all flex items-center gap-2 ${
                        activeTab === 'inventory' 
                        ? 'bg-black text-white shadow-md' 
                        : 'text-gray-500 hover:text-black hover:bg-white'
                    }`}
                >
                    <Package size={16}/> Stock Actual (Inventario)
                </button>
            </div>

            {/* TAB CONTENT: MOVEMENTS (FORM + LIST) */}
            {activeTab === 'movements' && (
                <div className="flex flex-col lg:flex-row gap-8 h-full">
                    
                    {/* FORM */}
                    <div className="w-full lg:w-1/3">
                        <div className="bg-white p-6 md:p-8 rounded-[2rem] shadow-xl border border-gray-200 sticky top-4">
                            
                            {/* FECHA Y TIPO */}
                            <div className="mb-6">
                                <label className={labelClass}><Calendar size={12} className="inline mr-1"/> Fecha</label>
                                <div className={inputWrapperClass}>
                                    <input 
                                        type="date" 
                                        className={`${inputClass} uppercase tracking-wide`} 
                                        value={date} 
                                        onChange={e => setDate(e.target.value)} 
                                    />
                                </div>
                            </div>
                            
                            <div className="mb-6">
                                <label className={labelClass}>Tipo de Operación</label>
                                <div className="flex bg-gray-100 rounded-xl p-1 border-2 border-transparent">
                                    <button 
                                        onClick={() => setType('IN')}
                                        className={`flex-1 py-3 rounded-lg font-black text-sm uppercase flex items-center justify-center gap-2 transition-all ${
                                            type === 'IN' 
                                            ? 'bg-black text-white shadow-md' 
                                            : 'text-gray-500 hover:bg-gray-200'
                                        }`}
                                    >
                                        <ArrowDown size={16}/> Ingreso
                                    </button>
                                    <button 
                                        onClick={() => setType('OUT')}
                                        className={`flex-1 py-3 rounded-lg font-black text-sm uppercase flex items-center justify-center gap-2 transition-all ${
                                            type === 'OUT' 
                                            ? 'bg-black text-white shadow-md' 
                                            : 'text-gray-500 hover:bg-gray-200'
                                        }`}
                                    >
                                        <ArrowUp size={16}/> Salida
                                    </button>
                                </div>
                            </div>

                            {/* MEDIDAS Y CANTIDAD */}
                            <div className="grid grid-cols-2 gap-4 mb-6">
                                <div>
                                    <label className={labelClass}>Ancho (cm)</label>
                                    <div className={inputWrapperClass}>
                                        <input 
                                            type="number" 
                                            className={inputClass} 
                                            placeholder="0" 
                                            value={width} 
                                            onChange={e => setWidth(e.target.value === '' ? '' : Number(e.target.value))} 
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className={labelClass}>Alto (cm)</label>
                                    <div className={inputWrapperClass}>
                                        <input 
                                            type="number" 
                                            className={inputClass} 
                                            placeholder="0" 
                                            value={height} 
                                            onChange={e => setHeight(e.target.value === '' ? '' : Number(e.target.value))} 
                                        />
                                    </div>
                                </div>
                                <div className="col-span-2">
                                    <label className={labelClass}>Cantidad</label>
                                    <div className={`${inputWrapperClass} ${type === 'IN' ? 'bg-green-50/50 border-green-900/20' : 'bg-red-50/50 border-red-900/20'}`}>
                                        <input 
                                            type="number" 
                                            className={inputClass} 
                                            placeholder="1" 
                                            value={quantity} 
                                            onChange={e => setQuantity(e.target.value === '' ? '' : Number(e.target.value))} 
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* BUTTON */}
                            <button 
                                onClick={handleAddMovement}
                                className={`w-full py-4 rounded-xl font-black uppercase tracking-widest text-white shadow-lg transform active:scale-95 transition-all flex items-center justify-center gap-3 ${
                                    type === 'IN' ? 'bg-black hover:bg-slate-800' : 'bg-black hover:bg-slate-800'
                                }`}
                            >
                                <Plus size={20} strokeWidth={3} /> 
                                {type === 'IN' ? 'Registrar Ingreso' : 'Registrar Salida'}
                            </button>
                        </div>
                    </div>

                    {/* LIST */}
                    <div className="w-full lg:w-2/3 bg-white rounded-[2rem] border border-gray-200 shadow-sm overflow-hidden flex flex-col">
                        <div className="bg-gray-50 p-5 flex flex-col md:flex-row justify-between items-center gap-4 border-b border-gray-200">
                            <span className="font-bold uppercase text-xs text-gray-500">Historial de Movimientos</span>
                            
                            {/* SEARCH BAR FOR HISTORY */}
                            <div className="relative w-full md:w-64">
                                <Search className="absolute left-3 top-2.5 text-gray-400" size={14} />
                                <input 
                                    className="w-full pl-9 pr-4 py-2 border border-black bg-white text-black rounded-lg text-sm font-bold focus:outline-none focus:ring-1 focus:ring-black placeholder-gray-500"
                                    placeholder="Buscar..."
                                    value={movementSearchTerm}
                                    onChange={(e) => setMovementSearchTerm(e.target.value)}
                                />
                            </div>
                        </div>
                        <div className="overflow-auto custom-scrollbar flex-1 p-2">
                            <table className="w-full text-sm text-left">
                                <thead className="text-gray-400 font-bold uppercase text-xs">
                                    <tr>
                                        <th className="p-4">Fecha</th>
                                        <th className="p-4">Medida</th>
                                        <th className="p-4 text-center">Operación</th>
                                        <th className="p-4 text-right">Cant</th>
                                        <th className="p-4 text-center"></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {filteredMovements.sort((a,b) => new Date(b.id).getTime() - new Date(a.id).getTime()).map(mov => (
                                        <tr key={mov.id} className="hover:bg-gray-50 transition-colors">
                                            <td className="p-4 font-bold text-gray-500">
                                                {formatDateDisplay(mov.date)}
                                            </td>
                                            <td className="p-4 font-black text-slate-900 text-lg">
                                                {mov.width} x {mov.height} <span className="text-xs text-gray-400 font-normal">cm</span>
                                            </td>
                                            <td className="p-4 text-center">
                                                <span className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wide border ${
                                                    mov.type === 'IN' 
                                                    ? 'bg-green-100 text-green-800 border-green-200' 
                                                    : 'bg-red-100 text-red-800 border-red-200'
                                                }`}>
                                                    {mov.type === 'IN' ? 'Ingreso' : 'Salida'}
                                                </span>
                                            </td>
                                            <td className={`p-4 text-right font-black text-lg ${mov.type === 'IN' ? 'text-green-600' : 'text-red-600'}`}>
                                                {mov.type === 'IN' ? '+' : '-'}{mov.quantity}
                                            </td>
                                            <td className="p-4 text-center">
                                                <button 
                                                    onClick={() => handleDelete(mov.id)} 
                                                    className="p-2 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                                >
                                                    <Trash2 size={16}/>
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                    {filteredMovements.length === 0 && (
                                        <tr><td colSpan={5} className="p-10 text-center text-gray-400 font-medium">No hay movimientos que coincidan.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB CONTENT: INVENTORY (FULL WIDTH) */}
            {activeTab === 'inventory' && (
                <div className="flex flex-col h-full bg-white rounded-[2rem] border border-gray-200 shadow-xl overflow-hidden animate-fadeIn">
                    
                    {/* INVENTORY HEADER */}
                    <div className="p-6 border-b border-gray-100 flex flex-col md:flex-row justify-between items-center gap-4 bg-gray-50">
                        <div className="relative w-full md:w-96">
                            <Search className="absolute left-3 top-3 text-gray-400" size={18} />
                            <input 
                                className="w-full pl-10 pr-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-black shadow-sm"
                                placeholder="Buscar medida..."
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="bg-white px-4 py-2 rounded-xl border border-gray-200 text-sm">
                                <span className="text-gray-500 font-bold uppercase text-xs block">Total Items</span>
                                <span className="text-xl font-black text-slate-900">{filteredStock.reduce((acc, i) => acc + i.qty, 0)}</span>
                            </div>
                            <button 
                                onClick={handleDownloadReport}
                                className="bg-slate-900 text-white px-6 py-3 rounded-xl font-bold uppercase text-sm shadow-md hover:bg-slate-800 transition-colors flex items-center gap-2"
                            >
                                <Download size={18}/> 
                                {selectedDims.length > 0 ? `Descargar Selección (${selectedDims.length})` : 'Descargar Todo'}
                            </button>
                        </div>
                    </div>

                    {/* INVENTORY TABLE */}
                    <div className="flex-1 overflow-auto custom-scrollbar">
                        <table className="w-full text-left">
                            <thead className="bg-white text-gray-500 font-bold uppercase text-xs sticky top-0 z-10 shadow-sm">
                                <tr>
                                    <th className="p-5 text-center w-16 bg-gray-50">
                                        <button onClick={toggleSelectAll} className="hover:text-blue-600 transition-colors">
                                            {selectedDims.length === filteredStock.length && filteredStock.length > 0 ? <CheckSquare size={20}/> : <Square size={20}/>}
                                        </button>
                                    </th>
                                    <th className="p-5 bg-gray-50">Medida (Bastidor)</th>
                                    <th className="p-5 text-center bg-gray-50">Cantidad</th>
                                    <th className="p-5 text-center bg-gray-50">Estado</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {filteredStock.map((item, idx) => {
                                    const isSelected = selectedDims.includes(item.dim);
                                    const isLowStock = item.qty < 5;
                                    
                                    return (
                                        <tr 
                                            key={idx} 
                                            className={`hover:bg-blue-50/30 transition-colors cursor-pointer ${isSelected ? 'bg-blue-50/50' : ''}`}
                                            onClick={() => toggleSelectDim(item.dim)}
                                        >
                                            <td className="p-5 text-center" onClick={(e) => { e.stopPropagation(); toggleSelectDim(item.dim); }}>
                                                <button className={`transition-colors ${isSelected ? 'text-blue-600' : 'text-gray-300'}`}>
                                                    {isSelected ? <CheckSquare size={20}/> : <Square size={20}/>}
                                                </button>
                                            </td>
                                            <td className="p-5">
                                                <span className="font-black text-2xl text-slate-900">{item.dim}</span> <span className="text-sm text-gray-400 font-bold">cm</span>
                                            </td>
                                            <td className="p-5 text-center">
                                                <span className="font-black text-2xl text-slate-900">{item.qty}</span>
                                            </td>
                                            <td className="p-5 text-center">
                                                {isLowStock ? (
                                                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-red-100 text-red-700 text-xs font-black uppercase tracking-wide border border-red-200">
                                                        <AlertCircle size={12}/> Bajo Stock
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center px-3 py-1 rounded-full bg-green-100 text-green-700 text-xs font-black uppercase tracking-wide border border-green-200">
                                                        OK
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                                {filteredStock.length === 0 && (
                                    <tr>
                                        <td colSpan={4} className="p-10 text-center text-gray-400 font-medium">
                                            No se encontraron items en el inventario.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};

export default StockManager;
