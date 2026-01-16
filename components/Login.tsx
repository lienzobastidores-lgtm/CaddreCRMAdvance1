
import React, { useState, useEffect } from 'react';
import { auth } from '../services/auth';
import { Lock, User, Mail, ArrowRight, CheckCircle2, Eye, EyeOff } from 'lucide-react';

interface LoginProps {
  onLoginSuccess: () => void;
}

const Login: React.FC<LoginProps> = ({ onLoginSuccess }) => {
  const hasUsers = auth.hasRegisteredUser();
  const [isRegistering, setIsRegistering] = useState(!hasUsers);
  const [memoryLoaded, setMemoryLoaded] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: ''
  });
  const [error, setError] = useState('');

  useEffect(() => {
    const user = auth.getUser();
    if (user) {
      setFormData({
        username: user.username || '',
        email: user.email || '',
        password: user.password || '' 
      });
      if (user.email || user.username) {
        setMemoryLoaded(true);
      }
    }
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isRegistering) {
      if (!formData.username || !formData.email || !formData.password) {
        setError('Por favor complete todos los campos.');
        return;
      }
      auth.register(formData);
      onLoginSuccess();
    } else {
      const success = auth.login(formData.email, formData.password);
      if (success) {
        onLoginSuccess();
      } else {
        setError('Credenciales incorrectas. Intente nuevamente.');
      }
    }
  };

  const toggleMode = () => {
    setIsRegistering(!isRegistering);
    setError('');
  };

  const inputClass = "w-full pl-10 pr-10 p-3 bg-white text-black border border-black rounded-lg focus:ring-2 focus:ring-slate-900 outline-none placeholder-gray-500 font-medium transition-shadow";

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden flex flex-col animate-fadeIn relative">
        
        {!isRegistering && memoryLoaded && (
            <div className="absolute top-4 right-4 flex items-center bg-green-50 text-green-700 px-3 py-1 rounded-full text-xs font-bold shadow-sm border border-green-200">
                <CheckCircle2 size={12} className="mr-1" /> Credenciales Recordadas
            </div>
        )}

        <div className="bg-slate-900 p-8 text-center">
          <h1 className="text-3xl font-bold text-white tracking-tight">CADDRE<span className="text-blue-500">CRM</span></h1>
          <p className="text-gray-400 text-sm mt-2">Gestión Profesional de Bastidores</p>
        </div>

        <div className="p-8">
          <h2 className="text-xl font-bold text-gray-900 mb-6 text-center uppercase tracking-wide">
            {isRegistering ? 'Crear Cuenta' : 'Ingresar'}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-5">
            
            {(isRegistering || formData.username || !isRegistering) && (
              <div className="space-y-1">
                <label htmlFor="username" className="text-xs font-bold text-gray-800 uppercase">Nombre de Usuario</label>
                <div className="relative">
                  <User className="absolute left-3 top-3 text-gray-500" size={18} />
                  <input 
                    id="username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    value={formData.username}
                    onChange={handleChange}
                    className={inputClass}
                    placeholder="Ej. Admin"
                    // REMOVED readOnly ATTRIBUTE THAT WAS CAUSING THE ISSUE
                  />
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="email" className="text-xs font-bold text-gray-800 uppercase">
                {isRegistering ? 'Email' : 'Usuario o Email'}
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 text-gray-500" size={18} />
                <input 
                  id="email"
                  name="email"
                  type="text"
                  autoComplete="username email" 
                  value={formData.email}
                  onChange={handleChange}
                  className={inputClass}
                  placeholder={isRegistering ? "admin@caddre.com" : "Usuario o Email"}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="password" className="text-xs font-bold text-gray-800 uppercase">Contraseña</label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 text-gray-500" size={18} />
                <input 
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={isRegistering ? "new-password" : "current-password"}
                  value={formData.password}
                  onChange={handleChange}
                  className={inputClass}
                  placeholder="••••••••"
                />
                <button 
                  type="button" 
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-gray-400 hover:text-slate-900 focus:outline-none"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="bg-red-50 border-l-4 border-red-500 p-3 rounded">
                <p className="text-red-700 text-sm font-bold text-center">
                  {error}
                </p>
              </div>
            )}

            <button 
              type="submit"
              className="w-full bg-slate-900 text-white font-bold py-3.5 rounded-lg shadow-lg hover:bg-slate-800 transition-transform hover:scale-[1.02] flex justify-center items-center mt-4 border border-slate-900"
            >
              {isRegistering ? 'REGISTRARSE' : 'INGRESAR'} <ArrowRight size={18} className="ml-2" />
            </button>
          </form>

          <div className="mt-6 text-center">
            {isRegistering ? (
              <p className="text-sm text-gray-600">
                ¿Ya tienes una cuenta?{' '}
                <button 
                  type="button"
                  onClick={toggleMode}
                  className="font-bold text-slate-900 hover:text-blue-600 hover:underline transition-colors"
                >
                  Ingresar
                </button>
              </p>
            ) : (
              <p className="text-sm text-gray-600">
                ¿No tienes cuenta?{' '}
                <button 
                  type="button"
                  onClick={toggleMode}
                  className="font-bold text-slate-900 hover:text-blue-600 hover:underline transition-colors"
                >
                  Registrarse
                </button>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
