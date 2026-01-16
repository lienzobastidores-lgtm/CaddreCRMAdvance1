
import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../services/db';
import { Supplier, Expense, SupplierTransaction, InvoiceCrossCheck, CrossCheckItem } from '../types';
import { Save, TrendingDown, Plus, Briefcase, Trash2, Wallet, Users, ArrowUpRight, ArrowDownRight, CreditCard, Lightbulb, AlertCircle, Calendar, Edit, X, FileText, Download, CheckSquare, Square, ShieldCheck, AlertTriangle, CheckCircle2, Pencil, RotateCcw, List, LayoutDashboard, Search } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart as RePieChart, Pie, Cell, Legend } from 'recharts';
import { generateSupplierReport, generateExpensesReport, generateCrossCheckReport, generateCrossCheckListReport } from '../services/pdfGenerator';
import { exportToCSV } from '../services/exportUtils';

interface ExpensesManagerProps {
  defaultTab?: 'expenses' | 'suppliers' | 'crosscheck';
}

const getLocalDate = () => {
    // Returns YYYY-MM-DD based on local time to avoid UTC shift
    const d = new Date();
    const offset = d.getTimezoneOffset();
    const local = new Date(d.getTime() - (offset*60*1000));
    return local.toISOString().split('T')[0];
};

const formatDateDisplay = (dateStr: string) => {
    if(!dateStr) return '-';
    // If it's a full ISO string (which shouldn't happen often for these fields), slice it
    const cleanDate = dateStr.split('T')[0];
    const [y, m, d] = cleanDate.split('-');
    // Strict string reconstruction to avoid timezone math
    return `${d}/${m}/${y}`;
};

const ExpensesManager: React.FC<ExpensesManagerProps> = ({ defaultTab = 'expenses' }) => {
  const [activeTab, setActiveTab] = useState<'expenses' | 'suppliers' | 'crosscheck'>(defaultTab);
  
  // NEW: Sub-tab for Expenses to split Form/Charts from History Table
  const [expenseSubTab, setExpenseSubTab] = useState<'dashboard' | 'history'>('dashboard');

  const [ccSubTab, setCcSubTab] = useState<'new' | 'history'>('new');

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [refresh, setRefresh] = useState(0);

  const [expenseForm, setExpenseForm] = useState({
      date: getLocalDate(),
      category: 'Varios',
      description: '',
      amount: ''
  });

  const [supplierForm, setSupplierForm] = useState({
      name: '', contact: '', category: '', notes: ''
  });

  const [transactionForm, setTransactionForm] = useState({
      id: '', 
      supplierId: 0,
      type: 'purchase',
      date: getLocalDate(),
      amount: '',
      description: ''
  });
  const [isEditingTx, setIsEditingTx] = useState(false);
  
  const [activeStatModal, setActiveStatModal] = useState<'purchase' | 'payment' | 'month' | 'balance' | null>(null);

  const [selectedSupplierId, setSelectedSupplierId] = useState<number | null>(null);

  type FilterType = 'all' | 'purchase' | 'payment' | 'month';
  const [txFilter, setTxFilter] = useState<FilterType>('all');
  const [selectedTxIds, setSelectedTxIds] = useState<string[]>([]);
  
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<string[]>([]);

  // SEARCH STATES
  const [expenseSearchTerm, setExpenseSearchTerm] = useState('');
  const [itemSearchTerm, setItemSearchTerm] = useState('');

  const [crossCheckSupplierId, setCrossCheckSupplierId] = useState<number | ''>('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>(''); 
  const [crossCheckItems, setCrossCheckItems] = useState<CrossCheckItem[]>([]);
  
  const [ccWidth, setCcWidth] = useState<number | ''>('');
  const [ccHeight, setCcHeight] = useState<number | ''>('');
  const [ccQty, setCcQty] = useState<number | ''>('');
  const [ccPrice, setCcPrice] = useState<number | ''>('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null); 

  const [savedCrossChecks, setSavedCrossChecks] = useState<InvoiceCrossCheck[]>([]);
  const [editingCheckId, setEditingCheckId] = useState<string | null>(null);
  const [selectedCheckIds, setSelectedCheckIds] = useState<string[]>([]); 

  const currentMonth = new Date().getMonth();
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  useEffect(() => {
    setSuppliers(db.getSuppliers());
    setExpenses(db.getExpenses());
    setSavedCrossChecks(db.getCrossChecks());
  }, [refresh]);

  useEffect(() => {
    setTxFilter('all');
    setSelectedTxIds([]);
    setActiveStatModal(null);
  }, [selectedSupplierId]);

  const handleSaveExpense = () => {
      if (!expenseForm.amount || !expenseForm.description) return alert("Complete monto y descripción");
      
      db.saveExpense({
          id: '',
          date: expenseForm.date,
          category: expenseForm.category as any,
          description: expenseForm.description,
          amount: Number(expenseForm.amount)
      });
      setExpenseForm({ ...expenseForm, description: '', amount: '' });
      setRefresh(prev => prev + 1);
      // Optional: Switch to history to show it was added? No, keep in dashboard for rapid entry.
      alert("Gasto registrado.");
  };

  const handleSaveSupplier = () => {
      if (!supplierForm.name) return alert("El nombre es obligatorio");
      db.saveSupplier({
          id: 0, 
          name: supplierForm.name,
          contact: supplierForm.contact,
          category: supplierForm.category,
          notes: supplierForm.notes,
          balance: 0
      });
      setSupplierForm({ name: '', contact: '', category: '', notes: '' });
      setRefresh(prev => prev + 1);
  };

  const handleDeleteSupplier = () => {
      if (!selectedSupplierId) return;
      if (confirm("¿Estás seguro de eliminar este proveedor? Se perderá todo el historial.")) {
          const newSuppliers = suppliers.filter(s => s.id !== selectedSupplierId);
          localStorage.setItem('lienzo_suppliers', JSON.stringify(newSuppliers)); 
          const allTxs = db.getSupplierTransactions();
          const newTxs = allTxs.filter(t => t.supplierId !== selectedSupplierId);
          localStorage.setItem('lienzo_supplier_tx', JSON.stringify(newTxs));
          
          setSelectedSupplierId(null);
          setRefresh(prev => prev + 1);
      }
  };

  const handleSaveTransaction = () => {
      if (!selectedSupplierId || !transactionForm.amount) return alert("Complete los datos");
      
      const amountVal = Number(transactionForm.amount);
      
      if (isEditingTx && transactionForm.id) {
          const allTxs = db.getSupplierTransactions();
          const oldTx = allTxs.find(t => t.id === transactionForm.id);
          const supplier = suppliers.find(s => s.id === selectedSupplierId);
          
          if (oldTx && supplier) {
              if (oldTx.type === 'purchase') supplier.balance -= oldTx.amount;
              else supplier.balance += oldTx.amount;
              
              if (transactionForm.type === 'purchase') supplier.balance += amountVal;
              else supplier.balance -= amountVal;
              
              db.saveSupplier(supplier);
              
              const updatedTx: SupplierTransaction = {
                  ...oldTx,
                  date: transactionForm.date,
                  type: transactionForm.type as 'purchase' | 'payment',
                  amount: amountVal,
                  description: transactionForm.description
              };
              const updatedTxs = allTxs.map(t => t.id === updatedTx.id ? updatedTx : t);
              localStorage.setItem('lienzo_supplier_tx', JSON.stringify(updatedTxs));
          }
      } else {
          db.addSupplierTransaction({
              id: '',
              supplierId: selectedSupplierId,
              type: transactionForm.type as 'purchase' | 'payment',
              date: transactionForm.date,
              amount: amountVal,
              description: transactionForm.description
          });
      }
      
      setTransactionForm({ id: '', supplierId: 0, type: 'purchase', date: getLocalDate(), amount: '', description: '' });
      setIsEditingTx(false);
      setRefresh(prev => prev + 1);
  };

  const handleEditTransaction = (tx: SupplierTransaction) => {
      setTransactionForm({
          id: tx.id,
          supplierId: tx.supplierId,
          type: tx.type,
          date: tx.date,
          amount: tx.amount.toString(),
          description: tx.description
      });
      setIsEditingTx(true);
      const formEl = document.getElementById('tx-form');
      if(formEl) formEl.scrollIntoView({ behavior: 'smooth' });
  };

  const handleDeleteTransaction = (tx: SupplierTransaction) => {
      if (confirm("¿Anular esta operación? Se recalculará el saldo del proveedor.")) {
          const supplier = suppliers.find(s => s.id === tx.supplierId);
          if (supplier) {
              if (tx.type === 'purchase') supplier.balance -= tx.amount;
              else supplier.balance += tx.amount;
              db.saveSupplier(supplier);
              
              const allTxs = db.getSupplierTransactions();
              const newTxs = allTxs.filter(t => t.id !== tx.id);
              localStorage.setItem('lienzo_supplier_tx', JSON.stringify(newTxs));
              setRefresh(prev => prev + 1);
          }
      }
  };

  const handleCancelEdit = () => {
      setTransactionForm({ id: '', supplierId: 0, type: 'purchase', date: getLocalDate(), amount: '', description: '' });
      setIsEditingTx(false);
  };

  const handleDeleteExpense = (id: string) => {
      if(confirm("¿Eliminar gasto?")) {
          db.deleteExpense(id);
          setRefresh(prev => prev + 1);
      }
  };

  const handleAddOrUpdateCrossCheckItem = () => {
      if(!ccWidth || !ccHeight || !ccQty || !ccPrice) return alert("Complete todos los campos del ítem");
      
      const newItemData: CrossCheckItem = {
          id: editingItemId || Date.now().toString(),
          width: Number(ccWidth),
          height: Number(ccHeight),
          quantity: Number(ccQty),
          unitPrice: Number(ccPrice),
          subtotal: Number(ccQty) * Number(ccPrice)
      };

      if (editingItemId) {
          setCrossCheckItems(prev => prev.map(item => item.id === editingItemId ? newItemData : item));
          setEditingItemId(null);
      } else {
          setCrossCheckItems([...crossCheckItems, newItemData]);
      }
      
      setCcWidth(''); setCcHeight(''); setCcQty(''); setCcPrice('');
  };

  const handleEditCrossCheckItem = (item: CrossCheckItem) => {
      setCcWidth(item.width);
      setCcHeight(item.height);
      setCcQty(item.quantity);
      setCcPrice(item.unitPrice);
      setEditingItemId(item.id);
  };

  const handleCancelCrossCheckEdit = () => {
      setCcWidth(''); setCcHeight(''); setCcQty(''); setCcPrice('');
      setEditingItemId(null);
  };

  const removeCrossCheckItem = (id: string) => {
      setCrossCheckItems(prev => prev.filter(i => i.id !== id));
      if (editingItemId === id) handleCancelCrossCheckEdit();
  };

  const handleSaveCrossCheck = () => {
      if (!selectedInvoiceId || crossCheckItems.length === 0) return alert("Seleccione una factura y cargue ítems.");
      
      const allTxs = db.getSupplierTransactions();
      const invoiceTx = allTxs.find(t => t.id === selectedInvoiceId);
      if(!invoiceTx) return alert("Factura no encontrada");
      
      const calculatedTotal = crossCheckItems.reduce((acc, item) => acc + item.subtotal, 0);
      const diff = invoiceTx.amount - calculatedTotal; 

      const checkData: InvoiceCrossCheck = {
          id: editingCheckId || Date.now().toString(),
          date: new Date().toISOString(),
          supplierId: Number(crossCheckSupplierId),
          transactionId: selectedInvoiceId,
          invoiceNumber: invoiceTx.description,
          expectedTotal: invoiceTx.amount,
          calculatedTotal: calculatedTotal,
          difference: diff,
          items: crossCheckItems
      };

      db.saveCrossCheck(checkData);
      setRefresh(prev => prev + 1);
      
      setCrossCheckItems([]);
      setSelectedInvoiceId('');
      setEditingCheckId(null);
      setEditingItemId(null);
      
      alert(editingCheckId ? "Control actualizado." : "Control guardado.");
  };

  const handleEditSavedCheck = (check: InvoiceCrossCheck) => {
      setCrossCheckSupplierId(check.supplierId);
      setSelectedInvoiceId(check.transactionId);
      setCrossCheckItems(check.items);
      setEditingCheckId(check.id);
      setCcSubTab('new');
  };

  const handleCancelSavedCheckEdit = () => {
      setCrossCheckSupplierId('');
      setSelectedInvoiceId('');
      setCrossCheckItems([]);
      setEditingCheckId(null);
      setEditingItemId(null);
  };
  
  const handleDeleteCrossCheck = (id: string) => {
      db.deleteCrossCheck(id);
      setRefresh(prev => prev + 1);
      if (editingCheckId === id) handleCancelSavedCheckEdit();
  };

  const toggleSelectCheck = (id: string) => {
      setSelectedCheckIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const toggleAllChecks = () => {
      if (selectedCheckIds.length === savedCrossChecks.length) {
          setSelectedCheckIds([]);
      } else {
          setSelectedCheckIds(savedCrossChecks.map(c => c.id));
      }
  };

  const handleDownloadCrossCheckBatchPDF = () => {
      const checksToExport = selectedCheckIds.length > 0 
        ? savedCrossChecks.filter(c => selectedCheckIds.includes(c.id))
        : savedCrossChecks;
      if (checksToExport.length === 0) return alert("No hay datos para exportar");
      if (checksToExport.length === 1) generateCrossCheckReport(checksToExport[0]);
      else generateCrossCheckListReport(checksToExport);
  };

  const handleDownloadCrossCheckBatchCSV = () => {
      const checksToExport = selectedCheckIds.length > 0 
        ? savedCrossChecks.filter(c => selectedCheckIds.includes(c.id))
        : savedCrossChecks;
      if (checksToExport.length === 0) return alert("No hay datos para exportar");
      const csvData = checksToExport.map(c => ({
          Fecha: formatDateDisplay(c.date.split('T')[0]),
          Factura: c.invoiceNumber,
          Total_Factura: c.expectedTotal,
          Total_Calculado: c.calculatedTotal,
          Diferencia: c.difference
      }));
      exportToCSV(csvData, 'Auditorias_Control_Cruzado', [
          { header: 'Fecha', key: 'Fecha' },
          { header: 'Factura', key: 'Factura' },
          { header: 'Total Factura', key: 'Total_Factura' },
          { header: 'Total Calculado', key: 'Total_Calculado' },
          { header: 'Diferencia', key: 'Diferencia' }
      ]);
  };

  const toggleExpenseSelection = (id: string) => {
      setSelectedExpenseIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const toggleAllExpenses = () => {
      if (selectedExpenseIds.length === expenses.length) {
          setSelectedExpenseIds([]);
      } else {
          setSelectedExpenseIds(expenses.map(e => e.id));
      }
  };

  const handleDownloadExpensesPDF = () => {
      const exportData = selectedExpenseIds.length > 0 
        ? expenses.filter(e => selectedExpenseIds.includes(e.id))
        : expenses;
      generateExpensesReport(exportData, `Reporte de Gastos ${selectedExpenseIds.length > 0 ? '(Selección)' : '(Completo)'}`);
  };

  const handleDownloadExpensesCSV = () => {
      const exportData = selectedExpenseIds.length > 0 
        ? expenses.filter(e => selectedExpenseIds.includes(e.id))
        : expenses;
      const csvData = exportData.map(e => ({
          Fecha: formatDateDisplay(e.date),
          Categoria: e.category,
          Descripcion: e.description,
          Monto: e.amount
      }));
      exportToCSV(csvData, 'Gastos_Operativos', [
          { header: 'Fecha', key: 'Fecha' },
          { header: 'Categoría', key: 'Categoria' },
          { header: 'Descripción', key: 'Descripcion' },
          { header: 'Monto', key: 'Monto' }
      ]);
  };

  const selectedSupplier = suppliers.find(s => s.id === selectedSupplierId);
  
  const rawSupplierHistory = useMemo(() => {
      if (!selectedSupplierId) return [];
      const txs = db.getSupplierTransactions();
      return txs.filter(t => t.supplierId === selectedSupplierId).sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [selectedSupplierId, refresh]);

  const supplierStats = useMemo(() => {
      if (!rawSupplierHistory) return { purchased: 0, paid: 0, currentMonthPurchases: 0, monthlyData: [], topPurchases: [], recentPayments: [] };
      const purchased = rawSupplierHistory.filter(t => t.type === 'purchase').reduce((acc, curr) => acc + curr.amount, 0);
      const paid = rawSupplierHistory.filter(t => t.type === 'payment').reduce((acc, curr) => acc + curr.amount, 0);
      const now = new Date();
      const currentMonthPurchases = rawSupplierHistory
        .filter(t => t.type === 'purchase' && new Date(t.date).getMonth() === now.getMonth() && new Date(t.date).getFullYear() === now.getFullYear())
        .reduce((acc, curr) => acc + curr.amount, 0);
      
      const last6Months = [];
      for (let i = 5; i >= 0; i--) {
          const d = new Date();
          d.setMonth(d.getMonth() - i);
          last6Months.push(d);
      }
      const monthlyMap: Record<string, { purchases: number, payments: number, netChange: number }> = {};
      last6Months.forEach(d => {
          const key = d.toLocaleString('es-ES', { month: 'short' });
          monthlyMap[key] = { purchases: 0, payments: 0, netChange: 0 };
      });
      rawSupplierHistory.forEach(t => {
          const [y, m] = t.date.split('-'); 
          const d = new Date(Number(y), Number(m)-1, 1);
          
          const diffTime = Math.abs(now.getTime() - d.getTime());
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
          if(diffDays < 180) {
              const key = d.toLocaleString('es-ES', { month: 'short' });
              if (monthlyMap[key]) {
                  if (t.type === 'purchase') {
                      monthlyMap[key].purchases += t.amount;
                      monthlyMap[key].netChange += t.amount;
                  }
                  else {
                      monthlyMap[key].payments += t.amount;
                      monthlyMap[key].netChange -= t.amount;
                  }
              }
          }
      });
      const monthlyData = last6Months.map(d => {
          const key = d.toLocaleString('es-ES', { month: 'short' });
          return { name: key, ...monthlyMap[key] };
      });
      const topPurchases = rawSupplierHistory.filter(t => t.type === 'purchase').sort((a,b) => b.amount - a.amount).slice(0, 5);
      const recentPayments = rawSupplierHistory.filter(t => t.type === 'payment').sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 5);
      return { purchased, paid, currentMonthPurchases, monthlyData, topPurchases, recentPayments };
  }, [rawSupplierHistory]);

  const filteredHistory = useMemo(() => {
      return rawSupplierHistory.filter(t => {
          if (txFilter === 'all') return true;
          if (txFilter === 'purchase') return t.type === 'purchase';
          if (txFilter === 'payment') return t.type === 'payment';
          if (txFilter === 'month') {
              const now = new Date();
              const [y, m] = t.date.split('-');
              return Number(m) === (now.getMonth() + 1) && Number(y) === now.getFullYear();
          }
          return true;
      });
  }, [rawSupplierHistory, txFilter]);

  const expenseAnalytics = useMemo(() => {
    const months = Array.from({length: 6}, (_, i) => {
        const d = new Date();
        d.setMonth(d.getMonth() - i);
        return d;
    }).reverse();

    const monthlyTrend = months.map(date => {
        const m = date.getMonth() + 1;
        const y = date.getFullYear();
        const total = expenses
            .filter(e => {
                if(!e.date) return false;
                const [ey, em] = e.date.split('-');
                return Number(em) === m && Number(ey) === y;
            })
            .reduce((sum, e) => sum + e.amount, 0);
        return {
            name: date.toLocaleString('es-ES', { month: 'short' }),
            fullDate: date,
            amount: total
        };
    });

    const categoryData: Record<string, number> = {};
    expenses.filter(e => {
        if(!e.date) return false;
        const [y, m] = e.date.split('-');
        return Number(m) === (currentMonth + 1) && Number(y) === currentYear;
    }).forEach(e => {
        categoryData[e.category] = (categoryData[e.category] || 0) + e.amount;
    });
    
    const pieData = Object.entries(categoryData).map(([name, value]) => ({ name, value }));
    const currentMonthTotal = monthlyTrend[5].amount;
    const prevMonthTotal = monthlyTrend[4].amount;
    const variation = prevMonthTotal > 0 ? ((currentMonthTotal - prevMonthTotal) / prevMonthTotal) * 100 : 0;
    
    const recommendations: string[] = [];
    if (variation > 20) recommendations.push(`Tus gastos subieron un ${variation.toFixed(1)}% respecto al mes pasado.`);
    if (categoryData['Transporte'] > (currentMonthTotal * 0.4)) recommendations.push("El transporte representa más del 40% de tus costos.");
    if (currentMonthTotal === 0) recommendations.push("Aún no has cargado gastos este mes.");

    return { monthlyTrend, pieData, variation, recommendations, prevMonthTotal };
  }, [expenses, currentMonth, currentYear]);

  const totalExpensesCurrentMonth = expenses
    .filter(e => {
        if(!e.date) return false;
        const [y, m] = e.date.split('-');
        return Number(m) === (currentMonth + 1) && Number(y) === currentYear;
    })
    .reduce((sum, e) => sum + e.amount, 0);

  const totalSupplierDebt = suppliers.reduce((sum, s) => sum + s.balance, 0);

  const COLORS = ['#0f172a', '#334155', '#475569', '#64748b', '#94a3b8'];
  const inputClass = "w-full p-2.5 bg-white text-black border border-black rounded-lg focus:outline-none focus:ring-2 focus:ring-black placeholder-gray-500 font-medium";
  const labelClass = "block text-xs font-bold text-gray-800 mb-1 uppercase tracking-wide";

  const handleDownloadSupplierReportCSV = () => {
      const txsToExport = selectedTxIds.length > 0 
        ? filteredHistory.filter(t => selectedTxIds.includes(t.id))
        : filteredHistory;
      
      if (txsToExport.length === 0) return alert("No hay movimientos para exportar.");

      const csvData = txsToExport.map(t => ({
          Fecha: formatDateDisplay(t.date),
          Tipo: t.type === 'purchase' ? 'Compra' : 'Pago',
          Detalle: t.description,
          Monto: t.amount
      }));

      exportToCSV(csvData, `Cuenta_${selectedSupplier?.name || 'Proveedor'}`, [
          { header: 'Fecha', key: 'Fecha' },
          { header: 'Tipo', key: 'Tipo' },
          { header: 'Detalle', key: 'Detalle' },
          { header: 'Monto', key: 'Monto' }
      ]);
  };

  const handleDownloadSupplierReportPDF = () => {
      if(!selectedSupplier) return;
      const txsToExport = selectedTxIds.length > 0 
        ? filteredHistory.filter(t => selectedTxIds.includes(t.id))
        : filteredHistory;
      
      if (txsToExport.length === 0) return alert("No hay movimientos para exportar.");
      
      generateSupplierReport(selectedSupplier, txsToExport);
  };

  const toggleTxSelection = (id: string) => {
      setSelectedTxIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const toggleAllSelection = () => {
      if (selectedTxIds.length === filteredHistory.length) {
          setSelectedTxIds([]);
      } else {
          setSelectedTxIds(filteredHistory.map(t => t.id));
      }
  };

  const filteredExpenses = useMemo(() => {
      if (!expenseSearchTerm) return expenses;
      const lower = expenseSearchTerm.toLowerCase();
      return expenses.filter(e => 
          e.description.toLowerCase().includes(lower) || 
          e.category.toLowerCase().includes(lower) ||
          e.amount.toString().includes(lower)
      );
  }, [expenses, expenseSearchTerm]);

  const filteredCrossCheckItems = useMemo(() => {
      if (!itemSearchTerm) return crossCheckItems;
      const lower = itemSearchTerm.toLowerCase();
      return crossCheckItems.filter(i => 
          `${i.width}x${i.height}`.includes(lower) ||
          i.quantity.toString().includes(lower) ||
          i.subtotal.toString().includes(lower)
      );
  }, [crossCheckItems, itemSearchTerm]);

  return (
    <div className="space-y-6 h-[calc(100vh-140px)] flex flex-col text-slate-900">
       <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div 
                onClick={() => setActiveTab('expenses')}
                className={`p-4 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                    activeTab === 'expenses' ? 'bg-slate-900 text-white border-slate-900 shadow-md' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }`}
            >
                <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-full ${activeTab === 'expenses' ? 'bg-slate-700' : 'bg-red-100 text-red-600'}`}>
                        <TrendingDown size={20} />
                    </div>
                    <div>
                        <p className="text-xs font-bold opacity-70 uppercase">Gastos (Mes)</p>
                        <p className="text-xl font-bold">${totalExpensesCurrentMonth.toLocaleString()}</p>
                    </div>
                </div>
            </div>

            <div 
                onClick={() => setActiveTab('suppliers')}
                className={`p-4 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                    activeTab === 'suppliers' ? 'bg-slate-900 text-white border-slate-900 shadow-md' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }`}
            >
                <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-full ${activeTab === 'suppliers' ? 'bg-slate-700' : 'bg-blue-100 text-blue-600'}`}>
                        <Users size={20} />
                    </div>
                    <div>
                        <p className="text-xs font-bold opacity-70 uppercase">Deuda Prov.</p>
                        <p className="text-xl font-bold">${totalSupplierDebt.toLocaleString()}</p>
                    </div>
                </div>
            </div>

            <div 
                onClick={() => setActiveTab('crosscheck')}
                className={`p-4 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                    activeTab === 'crosscheck' ? 'bg-slate-900 text-white border-slate-900 shadow-md' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }`}
            >
                <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-full ${activeTab === 'crosscheck' ? 'bg-slate-700' : 'bg-orange-100 text-orange-600'}`}>
                        <ShieldCheck size={20} />
                    </div>
                    <div>
                        <p className="text-xs font-bold opacity-70 uppercase">Control Facturas</p>
                        <p className="text-xl font-bold">Verificar</p>
                    </div>
                </div>
            </div>
       </div>

       <div className="flex-1 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col md:flex-row">
          
          {activeTab === 'expenses' && (
              <div className="w-full flex flex-col h-full animate-fadeIn overflow-hidden">
                  
                  {/* EXPENSES SUB-NAVIGATION */}
                  <div className="p-4 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
                        <div className="flex items-center gap-4">
                            <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                                <Wallet size={20}/> Gestión de Gastos
                            </h3>
                        </div>
                        <div className="flex bg-white border border-gray-300 p-1 rounded-lg">
                            <button
                                onClick={() => setExpenseSubTab('dashboard')}
                                className={`px-4 py-2 rounded-md text-xs font-bold uppercase transition-all flex items-center gap-2 ${
                                    expenseSubTab === 'dashboard' ? 'bg-slate-900 text-white shadow' : 'text-gray-500 hover:bg-gray-100'
                                }`}
                            >
                                <LayoutDashboard size={14}/> Carga & Tablero
                            </button>
                            <button
                                onClick={() => setExpenseSubTab('history')}
                                className={`px-4 py-2 rounded-md text-xs font-bold uppercase transition-all flex items-center gap-2 ${
                                    expenseSubTab === 'history' ? 'bg-slate-900 text-white shadow' : 'text-gray-500 hover:bg-gray-100'
                                }`}
                            >
                                <List size={14}/> Historial Completo
                            </button>
                        </div>
                  </div>

                  {/* DASHBOARD VIEW (FORM + CHARTS) */}
                  {expenseSubTab === 'dashboard' && (
                      <div className="flex-1 overflow-y-auto p-6">
                          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-full">
                              {/* COL 1: FORM */}
                              <div className="lg:col-span-1 bg-white p-6 rounded-2xl border border-black shadow-lg h-fit">
                                  <h3 className="font-bold text-sm mb-6 text-slate-900 uppercase tracking-wide flex items-center">
                                      <Plus size={16} className="mr-2"/> Nuevo Movimiento
                                  </h3>
                                  <div className="space-y-5">
                                      <div>
                                          <label className={labelClass}>Fecha</label>
                                          <input type="date" className={inputClass} value={expenseForm.date} onChange={e => setExpenseForm({...expenseForm, date: e.target.value})} />
                                      </div>
                                      <div>
                                          <label className={labelClass}>Categoría</label>
                                          <select className={inputClass} value={expenseForm.category} onChange={e => setExpenseForm({...expenseForm, category: e.target.value})}>
                                              <option value="Varios">Varios / General</option>
                                              <option value="Transporte">Transporte / Logística</option>
                                              <option value="Insumos">Insumos / Materiales</option>
                                              <option value="Servicios">Servicios / Impuestos</option>
                                              <option value="Sueldos">Sueldos y Comisiones</option>
                                          </select>
                                      </div>
                                      <div>
                                          <label className={labelClass}>Monto ($)</label>
                                          <input type="number" className={`${inputClass} font-black text-lg`} placeholder="0.00" value={expenseForm.amount} onChange={e => setExpenseForm({...expenseForm, amount: e.target.value})} />
                                      </div>
                                      <div>
                                          <label className={labelClass}>Descripción</label>
                                          <input type="text" className={inputClass} placeholder="Ej. Flete madera" value={expenseForm.description} onChange={e => setExpenseForm({...expenseForm, description: e.target.value})} />
                                      </div>
                                      <button onClick={handleSaveExpense} className="w-full bg-red-600 text-white py-4 rounded-xl font-black uppercase tracking-wide shadow-md hover:bg-red-700 flex items-center justify-center transform hover:scale-[1.02] transition-all">
                                          <Save size={20} className="mr-2"/> Registrar Gasto
                                      </button>
                                  </div>
                              </div>

                              {/* COL 2 & 3: CHARTS */}
                              <div className="lg:col-span-2 flex flex-col gap-6">
                                  {/* KPIs & Alerts */}
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                       <div className={`p-4 rounded-xl border flex items-center justify-between ${expenseAnalytics.variation > 0 ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}>
                                            <div>
                                                <p className="text-xs font-bold opacity-60 uppercase mb-1">Variación Mensual</p>
                                                <p className={`text-2xl font-black ${expenseAnalytics.variation > 0 ? 'text-red-600' : 'text-green-600'}`}>
                                                    {expenseAnalytics.variation > 0 ? '+' : ''}{expenseAnalytics.variation.toFixed(1)}%
                                                </p>
                                            </div>
                                            <div className={`p-2 rounded-full ${expenseAnalytics.variation > 0 ? 'bg-red-200' : 'bg-green-200'}`}>
                                                {expenseAnalytics.variation > 0 ? <ArrowUpRight size={24} className="text-red-700"/> : <ArrowDownRight size={24} className="text-green-700"/>}
                                            </div>
                                       </div>
                                       <div className="bg-blue-50 p-4 rounded-xl border border-blue-200">
                                            <h4 className="text-xs font-bold text-blue-800 uppercase mb-2 flex items-center gap-2">
                                                <Lightbulb size={14}/> Recomendaciones
                                            </h4>
                                            <ul className="space-y-1">
                                                {expenseAnalytics.recommendations.slice(0,2).map((rec, idx) => (
                                                    <li key={idx} className="text-[10px] text-blue-900 flex items-start gap-2 leading-tight">
                                                        • {rec}
                                                    </li>
                                                ))}
                                                {expenseAnalytics.recommendations.length === 0 && <li className="text-[10px] text-blue-800">Gastos bajo control.</li>}
                                            </ul>
                                       </div>
                                  </div>

                                  {/* Chart Container */}
                                  <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm flex-1 flex flex-col">
                                       <div className="flex justify-between items-center mb-4">
                                            <h4 className="font-bold text-slate-900 text-sm uppercase">Evolución & Distribución</h4>
                                       </div>
                                       <div className="flex-1 min-h-[250px] flex gap-4">
                                            <div className="w-2/3 h-full">
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <BarChart data={expenseAnalytics.monthlyTrend}>
                                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0"/>
                                                        <XAxis dataKey="name" tick={{fontSize: 10}} axisLine={false} tickLine={false}/>
                                                        <YAxis tick={{fontSize: 10}} axisLine={false} tickLine={false} tickFormatter={(val) => `$${val/1000}k`}/>
                                                        <Tooltip cursor={{fill: '#f1f5f9'}} />
                                                        <Bar dataKey="amount" fill="#0f172a" radius={[4, 4, 0, 0]} barSize={40} />
                                                    </BarChart>
                                                </ResponsiveContainer>
                                            </div>
                                            <div className="w-1/3 h-full">
                                                {expenseAnalytics.pieData.length > 0 ? (
                                                    <ResponsiveContainer width="100%" height="100%">
                                                        <RePieChart>
                                                            <Pie 
                                                                data={expenseAnalytics.pieData} 
                                                                cx="50%" cy="50%" 
                                                                innerRadius={30} outerRadius={60} 
                                                                paddingAngle={5} 
                                                                dataKey="value"
                                                            >
                                                                {expenseAnalytics.pieData.map((entry, index) => (
                                                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                                ))}
                                                            </Pie>
                                                            <Tooltip />
                                                        </RePieChart>
                                                    </ResponsiveContainer>
                                                ) : (
                                                    <div className="h-full flex items-center justify-center text-xs text-gray-400">Sin datos</div>
                                                )}
                                            </div>
                                       </div>
                                  </div>
                              </div>
                          </div>
                      </div>
                  )}

                  {/* FULL HISTORY VIEW (TABLE) */}
                  {expenseSubTab === 'history' && (
                      <div className="flex-1 flex flex-col bg-white overflow-hidden p-6 animate-fadeIn">
                          <div className="flex flex-col md:flex-row justify-between items-center mb-4 gap-4">
                              <div className="flex items-center gap-4 w-full">
                                  <div>
                                      <h4 className="font-bold text-slate-900 text-lg uppercase flex items-center gap-2">
                                          <List size={20}/> Detalle de Movimientos
                                      </h4>
                                      <p className="text-xs text-gray-500 mt-1">{filteredExpenses.length} registros encontrados.</p>
                                  </div>
                                  
                                  {/* SEARCH BAR EXPENSES */}
                                  <div className="relative w-full md:w-64 ml-auto md:ml-6">
                                      <Search className="absolute left-3 top-2.5 text-gray-400" size={14} />
                                      <input 
                                          className="w-full pl-9 pr-4 py-2 border border-black bg-white text-black rounded-lg text-sm font-bold focus:outline-none focus:ring-1 focus:ring-black placeholder-gray-500"
                                          placeholder="Buscar..."
                                          value={expenseSearchTerm}
                                          onChange={(e) => setExpenseSearchTerm(e.target.value)}
                                      />
                                  </div>
                              </div>
                              <div className="flex gap-2 shrink-0">
                                  <button onClick={handleDownloadExpensesCSV} className="bg-green-50 text-green-700 border border-green-200 px-4 py-2 rounded-lg text-xs font-bold flex items-center hover:bg-green-100 transition-colors">
                                      <Download size={14} className="mr-2"/> Excel
                                  </button>
                                  <button onClick={handleDownloadExpensesPDF} className="bg-slate-900 text-white px-4 py-2 rounded-lg text-xs font-bold flex items-center hover:bg-slate-800 transition-colors shadow-sm">
                                      <FileText size={14} className="mr-2"/> PDF
                                  </button>
                              </div>
                          </div>

                          <div className="border border-black rounded-xl overflow-hidden shadow-sm flex-1 flex flex-col bg-white">
                              <div className="overflow-auto custom-scrollbar flex-1">
                                <table className="w-full text-sm text-left">
                                    <thead className="bg-slate-900 text-white text-xs uppercase sticky top-0 z-10 shadow-sm">
                                        <tr>
                                            <th className="p-4 text-center w-12">
                                                <button onClick={toggleAllExpenses} className="text-white hover:text-blue-300">
                                                    {selectedExpenseIds.length === expenses.length && expenses.length > 0 ? <CheckSquare size={16}/> : <Square size={16}/>}
                                                </button>
                                            </th>
                                            <th className="p-4">Fecha</th>
                                            <th className="p-4">Categoría</th>
                                            <th className="p-4">Descripción</th>
                                            <th className="p-4 text-right">Monto</th>
                                            <th className="p-4 text-center">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-200">
                                        {filteredExpenses.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(exp => {
                                            const isSelected = selectedExpenseIds.includes(exp.id);
                                            return (
                                            <tr key={exp.id} className={`hover:bg-gray-50 transition-colors ${isSelected ? 'bg-blue-50' : ''}`}>
                                                <td className="p-4 text-center">
                                                    <button onClick={() => toggleExpenseSelection(exp.id)} className={`transition-colors ${isSelected ? 'text-blue-600' : 'text-gray-400'}`}>
                                                        {isSelected ? <CheckSquare size={16}/> : <Square size={16}/>}
                                                    </button>
                                                </td>
                                                <td className="p-4 text-gray-600 font-medium">{formatDateDisplay(exp.date)}</td>
                                                <td className="p-4">
                                                    <span className="bg-gray-100 text-gray-700 px-2 py-1 rounded text-xs font-bold uppercase">{exp.category}</span>
                                                </td>
                                                <td className="p-4 font-bold text-slate-800">{exp.description}</td>
                                                <td className="p-4 text-right font-black text-red-600">-${exp.amount.toLocaleString()}</td>
                                                <td className="p-4 text-center">
                                                    <button onClick={() => handleDeleteExpense(exp.id)} className="text-gray-300 hover:text-red-500 p-2 rounded hover:bg-red-50 transition-colors">
                                                        <Trash2 size={16}/>
                                                    </button>
                                                </td>
                                            </tr>
                                        )})}
                                        {filteredExpenses.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-gray-400 font-medium">Sin registros coincidentes.</td></tr>}
                                    </tbody>
                                </table>
                              </div>
                          </div>
                      </div>
                  )}
              </div>
          )}

          {activeTab === 'suppliers' && (
              <div className="w-full flex flex-col md:flex-row h-full animate-fadeIn">
                  <div className="w-full md:w-1/3 bg-gray-50 p-4 border-r border-gray-200 overflow-y-auto flex flex-col">
                       <button 
                          onClick={() => setSelectedSupplierId(null)} 
                          className="mb-4 w-full bg-slate-800 text-white border border-slate-900 py-3 rounded-lg font-bold hover:bg-slate-700 flex items-center justify-center shadow-md transition-all"
                       >
                           <Plus size={16} className="mr-2"/> Nuevo Proveedor
                       </button>
                       <div className="space-y-2 flex-1">
                           {suppliers.map(sup => (
                               <div 
                                  key={sup.id} 
                                  onClick={() => setSelectedSupplierId(sup.id)}
                                  className={`p-3 rounded-lg border cursor-pointer transition-all ${
                                      selectedSupplierId === sup.id ? 'bg-white border-black shadow-md ring-1 ring-black' : 'bg-white border-gray-300 hover:border-gray-50'
                                  }`}
                               >
                                   <div className="flex justify-between items-start">
                                       <h4 className="font-bold text-gray-900">{sup.name}</h4>
                                       <span className={`text-xs font-bold px-2 py-0.5 rounded ${
                                           sup.balance > 0 ? 'bg-red-100 text-red-700' : 
                                           sup.balance < 0 ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                                       }`}>
                                           {sup.balance === 0 ? '$0' : 
                                            sup.balance < 0 ? `+ $${Math.abs(sup.balance).toLocaleString()}` : 
                                            `$${sup.balance.toLocaleString()}`}
                                       </span>
                                   </div>
                                   <p className="text-xs text-gray-500 mt-1 font-medium">{sup.category}</p>
                               </div>
                           ))}
                           {suppliers.length === 0 && <p className="text-center text-gray-400 mt-4 text-sm">Sin proveedores.</p>}
                       </div>
                  </div>

                  <div className="flex-1 p-6 overflow-y-auto bg-white relative">
                      {selectedSupplierId && selectedSupplier ? (
                          <div className="space-y-6 animate-fadeIn">
                              <div className="flex justify-between items-start border-b border-gray-100 pb-4">
                                  <div>
                                      <h2 className="text-2xl font-bold text-slate-900">{selectedSupplier.name}</h2>
                                      <p className="text-sm text-gray-600 flex items-center font-medium mt-1">
                                          <Briefcase size={14} className="mr-1"/> {selectedSupplier.category} 
                                          <span className="mx-2 text-gray-300">|</span> 
                                          {selectedSupplier.contact}
                                      </p>
                                  </div>
                                  <div className="flex gap-2">
                                      <button 
                                        onClick={handleDownloadSupplierReportCSV}
                                        className="text-xs text-green-700 bg-green-50 hover:bg-green-100 px-3 py-1.5 rounded border border-green-200 transition-colors flex items-center font-bold shadow-sm"
                                        title="Excel"
                                      >
                                          <Download size={12} className="mr-1"/> Excel
                                      </button>
                                      <button 
                                        onClick={handleDownloadSupplierReportPDF}
                                        className="text-xs text-slate-800 bg-white hover:bg-gray-50 px-3 py-1.5 rounded border border-slate-300 transition-colors flex items-center font-bold shadow-sm"
                                        title={selectedTxIds.length > 0 ? `Descargar ${selectedTxIds.length} seleccionados` : 'Descargar lista filtrada'}
                                      >
                                          <FileText size={12} className="mr-1"/> PDF
                                      </button>
                                      <button 
                                        onClick={handleDeleteSupplier}
                                        className="text-xs text-red-500 hover:text-red-700 hover:bg-red-50 px-3 py-1.5 rounded border border-transparent hover:border-red-100 transition-colors flex items-center"
                                      >
                                          <Trash2 size={12} className="mr-1"/> Eliminar
                                      </button>
                                  </div>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                                  <div 
                                    onClick={() => setActiveStatModal('purchase')}
                                    className="p-4 rounded-xl border border-orange-200 bg-orange-50 cursor-pointer hover:border-orange-400 hover:shadow-md transition-all group"
                                  >
                                      <p className="text-xs font-bold text-orange-700 uppercase mb-1 flex items-center"><ArrowDownRight size={14} className="mr-1"/> Compras Hist.</p>
                                      <p className="text-xl font-bold text-slate-900">${supplierStats.purchased.toLocaleString()}</p>
                                      <p className="text-[10px] text-gray-500 mt-1 font-medium group-hover:text-orange-600 transition-colors">Ver tablas y comparativas &rarr;</p>
                                  </div>
                                  <div 
                                    onClick={() => setActiveStatModal('payment')}
                                    className="p-4 rounded-xl border border-green-200 bg-green-50 cursor-pointer hover:border-green-400 hover:shadow-md transition-all group"
                                  >
                                      <p className="text-xs font-bold text-green-700 uppercase mb-1 flex items-center"><ArrowUpRight size={14} className="mr-1"/> Pagos Realiz.</p>
                                      <p className="text-xl font-bold text-slate-900">${supplierStats.paid.toLocaleString()}</p>
                                      <p className="text-[10px] text-gray-500 mt-1 font-medium group-hover:text-green-600 transition-colors">Ver tablas y comparativas &rarr;</p>
                                  </div>
                                  <div 
                                    onClick={() => setActiveStatModal('month')}
                                    className="p-4 rounded-xl border border-purple-200 bg-purple-50 cursor-pointer hover:border-purple-400 hover:shadow-md transition-all group"
                                  >
                                      <p className="text-xs font-bold text-purple-700 uppercase mb-1 flex items-center"><Calendar size={14} className="mr-1"/> Compras (Mes)</p>
                                      <p className="text-xl font-bold text-slate-900">${supplierStats.currentMonthPurchases.toLocaleString()}</p>
                                      <p className="text-[10px] text-gray-500 mt-1 font-medium group-hover:text-purple-600 transition-colors">Ver análisis detallado &rarr;</p>
                                  </div>
                                  <div 
                                    onClick={() => setActiveStatModal('balance')}
                                    className={`p-4 rounded-xl border flex flex-col justify-center cursor-pointer hover:shadow-md transition-all group ${
                                      selectedSupplier.balance > 0 ? 'bg-red-50 border-red-200 hover:border-red-400' : 
                                      selectedSupplier.balance < 0 ? 'bg-emerald-50 border-emerald-200 hover:border-emerald-400' : 'bg-gray-50 border-gray-200'
                                  }`}>
                                      <p className={`text-xs font-bold uppercase mb-1 flex items-center ${
                                          selectedSupplier.balance > 0 ? 'text-red-700' : 
                                          selectedSupplier.balance < 0 ? 'text-emerald-700' : 'text-gray-600'
                                      }`}>
                                          {selectedSupplier.balance > 0 ? 'Saldo Deudor' : selectedSupplier.balance < 0 ? 'Saldo A Favor (Crédito)' : 'Al Día'}
                                      </p>
                                      <p className="text-xl font-bold text-slate-900">
                                          ${Math.abs(selectedSupplier.balance).toLocaleString()}
                                      </p>
                                      <p className="text--[10px] text-gray-500 mt-1 font-medium group-hover:text-slate-900 transition-colors">Ver evolución deuda &rarr;</p>
                                  </div>
                              </div>

                              <div id="tx-form" className="bg-white p-5 rounded-xl border border-gray-300 shadow-sm mt-4 relative">
                                  {isEditingTx && (
                                    <div className="absolute top-2 right-2">
                                        <button onClick={handleCancelEdit} className="text-gray-400 hover:text-gray-600"><X size={16}/></button>
                                    </div>
                                  )}
                                  <h4 className={`font-bold mb-4 text-sm uppercase flex items-center ${isEditingTx ? 'text-blue-600' : 'text-slate-900'}`}>
                                      <Wallet size={16} className="mr-2"/> {isEditingTx ? 'Editando Operación' : 'Registrar Nueva Operación'}
                                  </h4>
                                  <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
                                      <div>
                                          <label className={labelClass}>Operación</label>
                                          <select 
                                            className={inputClass}
                                            value={transactionForm.type} 
                                            onChange={e => setTransactionForm({...transactionForm, type: e.target.value})}
                                          >
                                              <option value="purchase">Compra (Genera Deuda)</option>
                                              <option value="payment">Pago (Resta Deuda)</option>
                                          </select>
                                      </div>
                                      <div>
                                          <label className={labelClass}>Fecha</label>
                                          <input 
                                            type="date"
                                            className={inputClass}
                                            value={transactionForm.date} 
                                            onChange={e => setTransactionForm({...transactionForm, date: e.target.value})}
                                          />
                                      </div>
                                      <div>
                                          <label className={labelClass}>Monto ($)</label>
                                          <input type="number" className={inputClass} value={transactionForm.amount} onChange={e => setTransactionForm({...transactionForm, amount: e.target.value})} />
                                      </div>
                                      <div>
                                          <label className={labelClass}>Detalle / Factura</label>
                                          <input type="text" className={inputClass} placeholder="Ej. Fac A-001" value={transactionForm.description} onChange={e => setTransactionForm({...transactionForm, description: e.target.value})} />
                                      </div>
                                      <button 
                                        onClick={handleSaveTransaction}
                                        className={`py-2.5 px-4 rounded-lg font-bold text-white shadow-md border border-black transition-all h-[44px] ${
                                            isEditingTx 
                                                ? 'bg-blue-600 hover:bg-blue-700'
                                                : transactionForm.type === 'purchase' ? 'bg-slate-900 hover:bg-slate-800' : 'bg-green-600 hover:bg-green-700'
                                        }`}
                                      >
                                          {isEditingTx ? 'Actualizar' : transactionForm.type === 'purchase' ? 'Cargar' : 'Pagar'}
                                      </button>
                                  </div>
                              </div>

                              <div>
                                  <h4 className="font-bold text-gray-900 mb-3 text-sm uppercase flex items-center gap-2">
                                      <CreditCard size={16}/> Movimientos {txFilter !== 'all' ? `(${txFilter === 'purchase' ? 'Compras' : txFilter === 'payment' ? 'Pagos' : 'Mes Actual'})` : 'Recientes'}
                                  </h4>
                                  <div className="border border-black rounded-lg overflow-hidden">
                                      <table className="w-full text-sm">
                                          <thead className="bg-slate-900 text-white text-xs uppercase">
                                              <tr>
                                                  <th className="p-3 text-center w-10">
                                                      <button onClick={toggleAllSelection} className="text-white hover:text-blue-300">
                                                          {selectedTxIds.length === filteredHistory.length && filteredHistory.length > 0 ? <CheckSquare size={16}/> : <Square size={16}/>}
                                                      </button>
                                                  </th>
                                                  <th className="p-3 text-left">Fecha</th>
                                                  <th className="p-3 text-left">Detalle</th>
                                                  <th className="p-3 text-right">Compra (Debe)</th>
                                                  <th className="p-3 text-right">Pago (Haber)</th>
                                                  <th className="p-3 text-center">Acciones</th>
                                              </tr>
                                          </thead>
                                          <tbody className="divide-y divide-gray-200 bg-white">
                                              {filteredHistory.map(tx => {
                                                  const isSelected = selectedTxIds.includes(tx.id);
                                                  return (
                                                  <tr key={tx.id} className={`hover:bg-gray-50 transition-colors ${isEditingTx && transactionForm.id === tx.id ? 'bg-blue-50' : ''} ${isSelected ? 'bg-blue-50' : ''}`}>
                                                      <td className="p-3 text-center">
                                                          <button onClick={() => toggleTxSelection(tx.id)} className={`transition-colors ${isSelected ? 'text-blue-600' : 'text-gray-400'}`}>
                                                              {isSelected ? <CheckSquare size={16}/> : <Square size={16}/>}
                                                          </button>
                                                      </td>
                                                      <td className="p-3 text-gray-900 font-medium">{formatDateDisplay(tx.date)}</td>
                                                      <td className="p-3 font-bold text-gray-800">{tx.description}</td>
                                                      <td className="p-3 text-right">
                                                          {tx.type === 'purchase' ? 
                                                            <span className="font-bold text-red-600 flex items-center justify-end bg-red-50 px-2 py-1 rounded w-fit ml-auto border border-red-100">
                                                                <ArrowDownRight size={14} className="mr-1"/> ${tx.amount.toLocaleString()}
                                                            </span> : '-'}
                                                      </td>
                                                      <td className="p-3 text-right">
                                                          {tx.type === 'payment' ? 
                                                            <span className="font-bold text-green-600 flex items-center justify-end bg-green-50 px-2 py-1 rounded w-fit ml-auto border border-green-100">
                                                                <ArrowUpRight size={14} className="mr-1"/> ${tx.amount.toLocaleString()}
                                                            </span> : '-'}
                                                      </td>
                                                      <td className="p-3 text-center">
                                                          <div className="flex justify-center gap-2">
                                                              <button onClick={() => handleEditTransaction(tx)} className="p-1 text-blue-600 hover:bg-blue-100 rounded" title="Editar">
                                                                  <Edit size={14}/>
                                                              </button>
                                                              <button onClick={() => handleDeleteTransaction(tx)} className="p-1 text-red-600 hover:bg-red-100 rounded" title="Anular/Eliminar">
                                                                  <Trash2 size={14}/>
                                                              </button>
                                                          </div>
                                                      </td>
                                                  </tr>
                                              )})}
                                              {filteredHistory.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-gray-400 font-medium">Sin movimientos registrados</td></tr>}
                                          </tbody>
                                      </table>
                                  </div>
                              </div>
                          </div>
                      ) : (
                          <div className="flex flex-col items-center justify-center h-full">
                               <div className="bg-white p-8 rounded-2xl border border-black shadow-xl w-full max-w-md">
                                   <div className="flex justify-center mb-4">
                                       <div className="bg-slate-900 p-4 rounded-full text-white shadow-lg">
                                            <Briefcase size={32} />
                                       </div>
                                   </div>
                                   <h3 className="text-xl font-bold text-slate-900 mb-6 text-center uppercase tracking-tight">Registrar Nuevo Proveedor</h3>
                                   <div className="space-y-4">
                                       <div>
                                            <label className={labelClass}>Nombre / Razón Social</label>
                                            <input className={inputClass} placeholder="Empresa S.A." value={supplierForm.name} onChange={e => setSupplierForm({...supplierForm, name: e.target.value})} />
                                       </div>
                                       <div>
                                            <label className={labelClass}>Rubro</label>
                                            <input className={inputClass} placeholder="Maderas, Telas, Logística..." value={supplierForm.category} onChange={e => setSupplierForm({...supplierForm, category: e.target.value})} />
                                       </div>
                                       <div>
                                            <label className={labelClass}>Contacto</label>
                                            <input className={inputClass} placeholder="Teléfono o Email" value={supplierForm.contact} onChange={e => setSupplierForm({...supplierForm, contact: e.target.value})} />
                                       </div>
                                       <div>
                                            <label className={labelClass}>Notas</label>
                                            <textarea className={inputClass} placeholder="Notas adicionales..." value={supplierForm.notes} onChange={e => setSupplierForm({...supplierForm, notes: e.target.value})} />
                                       </div>
                                       <button onClick={handleSaveSupplier} className="w-full bg-slate-900 text-white py-3.5 rounded-lg font-bold shadow-lg hover:bg-slate-800 transition-all border border-black mt-2">
                                           CREAR PROVEEDOR
                                       </button>
                                   </div>
                               </div>
                          </div>
                      )}
                  </div>
              </div>
          )}

          {activeTab === 'crosscheck' && (
              <div className="w-full flex flex-col h-full animate-fadeIn overflow-y-auto">
                   <div className="p-4 border-b border-gray-200 bg-white">
                        <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                             <div>
                                 <h3 className="text-xl font-bold text-slate-900 uppercase flex items-center gap-2">
                                    <ShieldCheck size={24} className={editingCheckId ? 'text-blue-600' : 'text-orange-600'}/>
                                    {editingCheckId ? 'EDITANDO AUDITORÍA' : 'CONTROL DE FACTURAS'}
                                </h3>
                                <p className="text-sm text-gray-500">Compare facturas contra remitos para detectar diferencias.</p>
                             </div>
                             
                             <div className="flex bg-gray-100 p-1 rounded-lg">
                                 <button 
                                    onClick={() => setCcSubTab('new')}
                                    className={`px-4 py-2 rounded-md text-sm font-bold transition-all ${ccSubTab === 'new' ? 'bg-white shadow text-slate-900' : 'text-gray-500 hover:bg-gray-200'}`}
                                 >
                                     Nueva Verificación
                                 </button>
                                 <button 
                                    onClick={() => setCcSubTab('history')}
                                    className={`px-4 py-2 rounded-md text-sm font-bold transition-all ${ccSubTab === 'history' ? 'bg-white shadow text-slate-900' : 'text-gray-500 hover:bg-gray-200'}`}
                                 >
                                     Historial de Auditorías
                                 </button>
                             </div>
                        </div>
                   </div>

                   <div className="flex-1 overflow-hidden relative">
                       {ccSubTab === 'new' && (
                           <div className="flex flex-col lg:flex-row h-full">
                               <div className="w-full lg:w-4/12 p-6 border-r border-gray-200 bg-white overflow-y-auto">
                                    {editingCheckId && (
                                        <div className="mb-4 bg-blue-50 border border-blue-200 p-3 rounded-lg flex justify-between items-center">
                                            <span className="text-xs font-bold text-blue-700 uppercase">Modo Edición</span>
                                            <button onClick={handleCancelSavedCheckEdit} className="text-blue-700 hover:bg-blue-100 p-1 rounded">
                                                <X size={16}/>
                                            </button>
                                        </div>
                                    )}

                                    <div className="space-y-6">
                                        <div className="p-4 rounded-xl border border-gray-200 bg-gray-50">
                                            <h4 className="text-xs font-bold uppercase text-gray-500 mb-3">1. Datos de Factura</h4>
                                            <div className="space-y-3">
                                                <div>
                                                    <label className={labelClass}>Proveedor</label>
                                                    <select 
                                                        className={inputClass}
                                                        value={crossCheckSupplierId}
                                                        onChange={e => {
                                                            setCrossCheckSupplierId(Number(e.target.value));
                                                            setSelectedInvoiceId('');
                                                        }}
                                                    >
                                                        <option value="">Seleccionar...</option>
                                                        {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                                                    </select>
                                                </div>
                                                {crossCheckSupplierId && (
                                                    <div>
                                                        <label className={labelClass}>Factura (Transacción)</label>
                                                        <select 
                                                            className={inputClass}
                                                            value={selectedInvoiceId}
                                                            onChange={e => setSelectedInvoiceId(e.target.value)}
                                                        >
                                                            <option value="">Seleccionar Comprobante...</option>
                                                            {db.getSupplierTransactions()
                                                                .filter(t => t.supplierId === crossCheckSupplierId && t.type === 'purchase')
                                                                .sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                                                                .map(t => (
                                                                    <option key={t.id} value={t.id}>
                                                                        {formatDateDisplay(t.date)} - {t.description} (${t.amount.toLocaleString()})
                                                                    </option>
                                                                ))
                                                            }
                                                        </select>
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <div className={`p-4 rounded-xl border border-gray-200 bg-white transition-opacity relative ${!selectedInvoiceId ? 'opacity-50 pointer-events-none' : ''}`}>
                                            {editingItemId && (
                                                <button onClick={handleCancelCrossCheckEdit} className="absolute top-2 right-2 text-gray-400 hover:text-gray-600">
                                                    <X size={16}/>
                                                </button>
                                            )}
                                            <h4 className={`text-xs font-bold uppercase mb-3 ${editingItemId ? 'text-blue-600' : 'text-gray-500'}`}>
                                                {editingItemId ? '2. Editando Ítem' : '2. Cargar Ítems Recibidos'}
                                            </h4>
                                            
                                            <div className="grid grid-cols-2 gap-3 mb-3">
                                                <div>
                                                    <label className={labelClass}>Ancho (cm)</label>
                                                    <input type="number" className={inputClass} placeholder="0" value={ccWidth} onChange={e => setCcWidth(e.target.value === '' ? '' : Number(e.target.value))} />
                                                </div>
                                                <div>
                                                    <label className={labelClass}>Alto (cm)</label>
                                                    <input type="number" className={inputClass} placeholder="0" value={ccHeight} onChange={e => setCcHeight(e.target.value === '' ? '' : Number(e.target.value))} />
                                                </div>
                                                <div>
                                                    <label className={labelClass}>Cantidad</label>
                                                    <input type="number" className={inputClass} placeholder="0" value={ccQty} onChange={e => setCcQty(e.target.value === '' ? '' : Number(e.target.value))} />
                                                </div>
                                                <div>
                                                    <label className={labelClass}>Precio Unit. ($)</label>
                                                    <input type="number" className={inputClass} placeholder="0.00" value={ccPrice} onChange={e => setCcPrice(e.target.value === '' ? '' : Number(e.target.value))} />
                                                </div>
                                            </div>
                                            <button 
                                                onClick={handleAddOrUpdateCrossCheckItem}
                                                className={`w-full py-3 rounded-lg font-bold text-sm shadow-sm border transition-colors ${editingItemId ? 'bg-blue-600 text-white border-blue-700 hover:bg-blue-700' : 'bg-slate-800 text-white border-slate-900 hover:bg-slate-900'}`}
                                            >
                                                {editingItemId ? <RotateCcw size={16} className="inline mr-1"/> : <Plus size={16} className="inline mr-1"/>}
                                                {editingItemId ? 'ACTUALIZAR ÍTEM' : 'AGREGAR ÍTEM'}
                                            </button>
                                        </div>
                                    </div>
                               </div>

                               <div className="flex-1 bg-gray-50 flex flex-col h-full overflow-hidden">
                                   <div className="flex-1 overflow-auto p-6">
                                       <div className="flex justify-between items-center mb-3">
                                            <h4 className="font-bold text-sm uppercase text-slate-900">Ítems Calculados</h4>
                                            {/* SEARCH BAR CALCULATED ITEMS */}
                                            <div className="relative w-full md:w-48">
                                                <Search className="absolute left-3 top-2.5 text-gray-400" size={12} />
                                                <input 
                                                    className="w-full pl-8 pr-3 py-1.5 border border-black bg-white text-black rounded-lg text-xs font-bold focus:outline-none focus:ring-1 focus:ring-black placeholder-gray-500"
                                                    placeholder="Buscar item..."
                                                    value={itemSearchTerm}
                                                    onChange={(e) => setItemSearchTerm(e.target.value)}
                                                />
                                            </div>
                                       </div>
                                       <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
                                           <table className="w-full text-sm">
                                               <thead className="bg-gray-100 text-gray-500 font-bold text-xs uppercase">
                                                   <tr>
                                                       <th className="p-4 text-left">Medida</th>
                                                       <th className="p-4 text-center">Cant</th>
                                                       <th className="p-4 text-right">Unitario</th>
                                                       <th className="p-4 text-right">Subtotal</th>
                                                       <th className="p-4 w-20 text-center">Acciones</th>
                                                   </tr>
                                               </thead>
                                               <tbody className="divide-y divide-gray-100">
                                                   {filteredCrossCheckItems.map(item => (
                                                       <tr key={item.id} className={`hover:bg-gray-50 ${editingItemId === item.id ? 'bg-blue-50' : ''}`}>
                                                           <td className="p-4 font-bold text-slate-800">{item.width} x {item.height} cm</td>
                                                           <td className="p-4 text-center">{item.quantity}</td>
                                                           <td className="p-4 text-right text-gray-500">${item.unitPrice.toLocaleString()}</td>
                                                           <td className="p-4 text-right font-bold">${item.subtotal.toLocaleString()}</td>
                                                           <td className="p-4 text-center flex justify-center gap-2">
                                                               <button onClick={() => handleEditCrossCheckItem(item)} className="text-blue-600 hover:bg-blue-100 p-1.5 rounded transition-colors">
                                                                   <Pencil size={16}/>
                                                               </button>
                                                               <button onClick={() => removeCrossCheckItem(item.id)} className="text-gray-400 hover:text-red-500 p-1.5 rounded transition-colors">
                                                                   <Trash2 size={16}/>
                                                               </button>
                                                           </td>
                                                       </tr>
                                                   ))}
                                                   {filteredCrossCheckItems.length === 0 && <tr><td colSpan={5} className="p-12 text-center text-gray-400 font-medium">No hay ítems cargados o no coinciden con la búsqueda.</td></tr>}
                                               </tbody>
                                           </table>
                                       </div>
                                   </div>

                                   {selectedInvoiceId && (
                                       <div className="bg-white border-t border-gray-200 p-6 shadow-[0_-5px_20px_rgba(0,0,0,0.05)] z-10">
                                           {(() => {
                                               const invoiceTx = db.getSupplierTransactions().find(t => t.id === selectedInvoiceId);
                                               const expected = invoiceTx ? invoiceTx.amount : 0;
                                               const calculated = crossCheckItems.reduce((acc, i) => acc + i.subtotal, 0);
                                               const diff = expected - calculated;
                                               const diffAbs = Math.abs(diff);
                                               
                                               let statusColor = 'bg-green-100 text-green-700 border-green-200';
                                               let statusIcon = <CheckCircle2 size={24}/>;
                                               let statusTitle = "CONTROL EXACTO";
                                               let statusDesc = "El cálculo coincide con la factura cargada.";

                                               if (diffAbs > 500) { 
                                                    statusColor = 'bg-red-100 text-red-700 border-red-200';
                                                    statusIcon = <AlertCircle size={24}/>;
                                                    statusTitle = "ERROR EN FACTURA";
                                                    statusDesc = "Hay una diferencia significativa. Revise cantidades o precios.";
                                               } else if (diffAbs > 0) {
                                                    statusColor = 'bg-orange-100 text-orange-700 border-orange-200';
                                                    statusIcon = <AlertTriangle size={24}/>;
                                                    statusTitle = "DIFERENCIA MENOR";
                                                    statusDesc = "Pequeña diferencia (tolerancia $500). Puede ser redondeo.";
                                               }

                                               return (
                                                   <div className="flex flex-col gap-6 w-full">
                                                       <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
                                                           <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 text-center">
                                                               <p className="text-xs font-bold text-gray-400 uppercase mb-1">Total Factura</p>
                                                               <p className="text-xl md:text-2xl font-black text-slate-900 truncate" title={`$${expected.toLocaleString()}`}>${expected.toLocaleString()}</p>
                                                           </div>
                                                           <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 text-center">
                                                               <p className="text-xs font-bold text-gray-400 uppercase mb-1">Total Calculado</p>
                                                               <p className="text-xl md:text-2xl font-black text-slate-900 truncate" title={`$${calculated.toLocaleString()}`}>${calculated.toLocaleString()}</p>
                                                           </div>
                                                           <div className={`p-4 rounded-xl border text-center ${diffAbs === 0 ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
                                                               <p className={`text-xs font-bold uppercase mb-1 ${diffAbs === 0 ? 'text-green-600' : 'text-red-500'}`}>Diferencia</p>
                                                               <p className={`text-xl md:text-2xl font-black truncate ${diffAbs === 0 ? 'text-green-700' : 'text-red-700'}`}>
                                                                   ${diff.toLocaleString()}
                                                               </p>
                                                           </div>
                                                       </div>

                                                       <div className="flex flex-col md:flex-row gap-4 w-full">
                                                           <div className={`flex-1 p-4 rounded-xl border flex items-center gap-4 ${statusColor}`}>
                                                               <div className="p-2 bg-white/50 rounded-full shrink-0">
                                                                  {statusIcon}
                                                               </div>
                                                               <div className="overflow-hidden">
                                                                   <h4 className="font-black uppercase text-sm truncate">{statusTitle}</h4>
                                                                   <p className="text-xs font-medium opacity-80 truncate">{statusDesc}</p>
                                                               </div>
                                                           </div>

                                                           <button 
                                                                onClick={handleSaveCrossCheck}
                                                                disabled={crossCheckItems.length === 0}
                                                                className={`md:w-auto px-8 py-4 rounded-xl font-black text-white shadow-lg uppercase tracking-wide transition-all whitespace-nowrap ${
                                                                    crossCheckItems.length === 0 ? 'bg-gray-300 cursor-not-allowed' : 'bg-slate-900 hover:bg-slate-800 transform hover:scale-[1.02]'
                                                                }`}
                                                           >
                                                               {editingCheckId ? 'ACTUALIZAR' : 'GUARDAR'}
                                                           </button>
                                                       </div>
                                                   </div>
                                               );
                                           })()}
                                       </div>
                                   )}
                               </div>
                           </div>
                       )}

                       {ccSubTab === 'history' && (
                           <div className="h-full flex flex-col bg-gray-50 p-6 overflow-y-auto">
                                <div className="flex justify-between items-center mb-4">
                                    <h3 className="font-bold text-lg text-slate-900 uppercase">Registros Guardados</h3>
                                    <div className="flex gap-2">
                                        <button 
                                            onClick={handleDownloadCrossCheckBatchCSV}
                                            className="text-xs font-bold bg-green-50 text-green-700 hover:bg-green-100 px-4 py-2 rounded border border-green-200 flex items-center gap-2 shadow-sm"
                                        >
                                            <Download size={14}/> Excel {selectedCheckIds.length > 0 && `(${selectedCheckIds.length})`}
                                        </button>
                                        <button 
                                            onClick={handleDownloadCrossCheckBatchPDF}
                                            className="text-xs font-bold bg-white text-slate-700 hover:bg-gray-50 px-4 py-2 rounded border border-gray-300 flex items-center gap-2 shadow-sm"
                                        >
                                            <FileText size={14}/> PDF {selectedCheckIds.length > 0 && `(${selectedCheckIds.length})`}
                                        </button>
                                    </div>
                                </div>
                                <div className="border border-black rounded-xl overflow-hidden shadow-sm bg-white flex-1">
                                    <table className="w-full text-sm text-left">
                                        <thead className="bg-slate-900 text-white font-bold uppercase text-xs">
                                            <tr>
                                                <th className="p-4 text-center w-12">
                                                    <button onClick={toggleAllChecks} className="text-white hover:text-blue-300">
                                                        {selectedCheckIds.length === savedCrossChecks.length && savedCrossChecks.length > 0 ? <CheckSquare size={18}/> : <Square size={18}/>}
                                                    </button>
                                                </th>
                                                <th className="p-4">Fecha</th>
                                                <th className="p-4">Factura / Detalle</th>
                                                <th className="p-4 text-right">Total Factura</th>
                                                <th className="p-4 text-right">Calculado</th>
                                                <th className="p-4 text-right">Diferencia</th>
                                                <th className="p-4 text-center">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-200">
                                            {savedCrossChecks.sort((a,b) => new Date(b.id).getTime() - new Date(a.id).getTime()).map(check => {
                                                const diffAbs = Math.abs(check.difference);
                                                const isOk = diffAbs < 500;
                                                const isSelected = selectedCheckIds.includes(check.id);
                                                const isEditing = editingCheckId === check.id;

                                                return (
                                                    <tr key={check.id} className={`hover:bg-gray-50 transition-colors ${isEditing ? 'bg-blue-50 border-l-4 border-blue-600' : ''} ${isSelected ? 'bg-blue-50/30' : ''}`}>
                                                        <td className="p-4 text-center">
                                                            <button onClick={() => toggleSelectCheck(check.id)} className={`transition-colors ${isSelected ? 'text-blue-600' : 'text-gray-300'}`}>
                                                                {isSelected ? <CheckSquare size={18}/> : <Square size={18}/>}
                                                            </button>
                                                        </td>
                                                        <td className="p-4 text-gray-500 font-medium">{formatDateDisplay(check.date)}</td>
                                                        <td className="p-4 font-bold text-slate-800">{check.invoiceNumber}</td>
                                                        <td className="p-4 text-right text-gray-600">${check.expectedTotal.toLocaleString()}</td>
                                                        <td className="p-4 text-right font-bold">${check.calculatedTotal.toLocaleString()}</td>
                                                        <td className="p-4 text-right font-bold">
                                                            <span className={`px-3 py-1 rounded-full text-xs ${isOk ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                                                ${check.difference.toLocaleString()}
                                                            </span>
                                                        </td>
                                                        <td className="p-4 text-center">
                                                            <div className="flex justify-center gap-2">
                                                                <button 
                                                                    onClick={() => handleEditSavedCheck(check)} 
                                                                    className={`p-2 rounded-lg transition-colors ${isEditing ? 'bg-blue-600 text-white shadow-md' : 'text-blue-600 hover:bg-blue-50'}`} 
                                                                    title="Editar / Corregir"
                                                                >
                                                                    <Pencil size={16}/>
                                                                </button>
                                                                <button 
                                                                    onClick={(e) => {
                                                                        e.stopPropagation(); // Stop row click implicit actions
                                                                        handleDeleteCrossCheck(check.id);
                                                                    }} 
                                                                    className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors" 
                                                                    title="Eliminar registro permanentemente"
                                                                >
                                                                    <Trash2 size={16}/>
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                            {savedCrossChecks.length === 0 && <tr><td colSpan={7} className="p-10 text-center text-gray-400 font-medium">No hay auditorías guardadas.</td></tr>}
                                        </tbody>
                                    </table>
                                </div>
                           </div>
                       )}
                   </div>
              </div>
          )}
       </div>
    </div>
  );
};

export default ExpensesManager;
