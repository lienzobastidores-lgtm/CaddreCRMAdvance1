
import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../services/db';
import { Client, Task } from '../types';
import { CalendarCheck, CheckCircle2, Circle, Clock, Filter, AlertCircle, ArrowRight } from 'lucide-react';

const TaskManager: React.FC = () => {
  const [clients, setClients] = useState<Client[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'today' | 'completed'>('pending');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    setClients(db.getClients());
  }, [refresh]);

  // FLATTEN TASKS
  const allTasks = useMemo(() => {
      const list: { task: Task, clientName: string, clientPhone: string, clientId: number }[] = [];
      clients.forEach(c => {
          if(c.tasks) {
              c.tasks.forEach(t => {
                  list.push({
                      task: t,
                      clientName: `${c.nombre} ${c.apellido}`,
                      clientPhone: c.telefono || '',
                      clientId: c.id
                  });
              });
          }
      });
      // Sort by Date (Nearest first)
      return list.sort((a,b) => new Date(a.task.startDate).getTime() - new Date(b.task.startDate).getTime());
  }, [clients]);

  const filteredTasks = useMemo(() => {
      const todayStr = new Date().toISOString().split('T')[0];
      
      return allTasks.filter(item => {
          if (filter === 'completed') return item.task.completed;
          if (filter === 'pending') return !item.task.completed;
          if (filter === 'today') {
              return !item.task.completed && item.task.startDate === todayStr;
          }
          return true; // all
      });
  }, [allTasks, filter]);

  const handleToggleTask = (clientId: number, taskId: string) => {
      const client = clients.find(c => c.id === clientId);
      if(!client || !client.tasks) return;

      const updatedClient = { ...client };
      updatedClient.tasks = updatedClient.tasks?.map(t => t.id === taskId ? { ...t, completed: !t.completed } : t);
      
      db.saveClient(updatedClient);
      setRefresh(prev => prev + 1);
  };

  const getStatusColor = (task: Task) => {
      if (task.completed) return 'bg-green-100 text-green-700 border-green-200';
      const today = new Date().toISOString().split('T')[0];
      if (task.startDate < today) return 'bg-red-50 text-red-700 border-red-200'; // Overdue
      if (task.startDate === today) return 'bg-blue-50 text-blue-700 border-blue-200'; // Today
      return 'bg-white border-gray-200 text-gray-600'; // Future
  };

  return (
    <div className="h-[calc(100vh-140px)] flex flex-col space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4">
            <div>
                <h2 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center">
                    <CalendarCheck size={32} className="mr-3 text-slate-700"/> Agenda de Tareas
                </h2>
                <p className="text-gray-500 text-sm mt-1">Seguimiento global de acciones con clientes.</p>
            </div>
            
            <div className="flex bg-white p-1 rounded-xl shadow-sm border border-gray-200 overflow-x-auto">
                {['pending', 'today', 'completed', 'all'].map((f) => (
                    <button
                        key={f}
                        onClick={() => setFilter(f as any)}
                        className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wide transition-all whitespace-nowrap ${
                            filter === f ? 'bg-slate-900 text-white shadow' : 'text-gray-500 hover:bg-gray-50'
                        }`}
                    >
                        {f === 'pending' ? 'Pendientes' : f === 'today' ? 'Para Hoy' : f === 'completed' ? 'Completadas' : 'Todas'}
                    </button>
                ))}
            </div>
        </div>

        <div className="flex-1 bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
            <div className="flex-1 overflow-y-auto p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredTasks.map(({ task, clientName, clientId }) => {
                        const isOverdue = !task.completed && new Date(task.startDate) < new Date(new Date().setHours(0,0,0,0));
                        
                        return (
                            <div key={task.id} className={`p-4 rounded-xl border-l-4 shadow-sm flex flex-col justify-between transition-all hover:shadow-md ${task.completed ? 'border-l-green-500 bg-gray-50 opacity-60' : isOverdue ? 'border-l-red-500 bg-white' : 'border-l-blue-500 bg-white'}`}>
                                
                                <div className="flex justify-between items-start mb-3">
                                    <h4 className="font-bold text-slate-900 text-sm">{task.title}</h4>
                                    {isOverdue && <span className="bg-red-100 text-red-600 text-[10px] font-bold px-2 py-1 rounded flex items-center"><AlertCircle size={10} className="mr-1"/> Atrasada</span>}
                                </div>

                                <div className="text-xs text-gray-500 mb-4 space-y-1">
                                    <p className="flex items-center gap-1"><Clock size={12}/> {new Date(task.startDate).toLocaleDateString()}</p>
                                    <p className="font-bold text-slate-700">{clientName}</p>
                                </div>

                                <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                                    <button 
                                        onClick={() => handleToggleTask(clientId, task.id)}
                                        className={`flex items-center text-xs font-bold px-3 py-2 rounded-lg transition-colors ${
                                            task.completed ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600 hover:bg-green-50 hover:text-green-600'
                                        }`}
                                    >
                                        {task.completed ? <CheckCircle2 size={14} className="mr-2"/> : <Circle size={14} className="mr-2"/>}
                                        {task.completed ? 'Completada' : 'Marcar Lista'}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                    
                    {filteredTasks.length === 0 && (
                        <div className="col-span-full py-20 text-center flex flex-col items-center justify-center text-gray-400">
                            <CheckCircle2 size={48} className="mb-4 opacity-20"/>
                            <p className="font-medium">No hay tareas en esta vista.</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    </div>
  );
};

export default TaskManager;
