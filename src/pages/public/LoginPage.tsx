import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, LogIn, ScanBarcode } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { BrandLogo } from '../../components/ui/BrandLogo.tsx';

const DEMO_ACCOUNTS = [
  { label: 'Super Admin', email: 'admin@autobarriere.ma', desc: 'Accès complet plateforme & paramètres' },
  { label: 'Gestionnaire RH', email: 'rh1@autobarriere.ma', desc: 'Employés, affectations, recrutement, paie' },
  { label: 'Superviseur Tanger', email: 'sup.tanger@autobarriere.ma', desc: 'Pointages & évaluations (TFZ & Tanger Med)' },
  { label: 'Responsable Usine (TFZ)', email: 'usine.tfz@client.ma', desc: 'Cloisonné uniquement sur Maghreb Automotive' },
  { label: 'Employé (Opérateur)', email: 'emp001@autobarriere.ma', desc: 'Portail mobile salarié : planning, congés, heures' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('admin@autobarriere.ma');
  const [password, setPassword] = useState('AutoBarriere2026!');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submitLogin = async (targetEmail: string, targetPassword: string) => {
    setError('');
    setLoading(true);
    try {
      const loggedUser = await login(targetEmail, targetPassword);
      showToast(`Bienvenue, ${loggedUser.name}`);
      navigate(loggedUser.role === 'employee' ? '/employee' : '/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitLogin(email, password);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
      <div className="lg:col-span-6 bg-white dark:bg-slate-900 p-7 sm:p-8 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="mb-4">
          <BrandLogo className="h-10 w-auto" />
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-orange-600 dark:text-orange-400 mb-2">
          <Lock className="w-3.5 h-3.5" />
          <span>Authentification sécurisée</span>
        </div>
        <h1 className="font-display text-2xl font-bold text-[#0F2A44] dark:text-white mb-2">
          Accéder à votre espace AutoBarrière
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
          Connectez-vous avec votre compte collaborateur, RH, superviseur ou responsable d’usine partenaire.
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Email professionnel</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Mot de passe</label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#0F2A44] hover:bg-[#163a5c] dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-sm font-semibold transition-colors"
          >
            <LogIn className="w-4 h-4" />
            <span>{loading ? 'Connexion…' : 'Se connecter'}</span>
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Contrôleur ou inspecteur terrain ?
          </span>
          <Link
            to="/scan"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2A44] dark:text-orange-400 hover:underline whitespace-nowrap"
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            <span>Poste privé Scan (/scan)</span>
          </Link>
        </div>
      </div>

      {/* Quick Role Switcher for Testing All 5 RBAC Roles */}
      <div className="lg:col-span-6 space-y-3">
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          Comptes de démonstration par rôle (mot de passe : AutoBarriere2026!)
        </div>
        <div className="space-y-2.5">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              type="button"
              disabled={loading}
              onClick={() => {
                setEmail(acc.email);
                setPassword('AutoBarriere2026!');
                submitLogin(acc.email, 'AutoBarriere2026!');
              }}
              className="w-full text-start bg-white dark:bg-slate-900 hover:border-orange-500 dark:hover:border-orange-500 p-4 rounded-xl border border-slate-200 dark:border-slate-800 transition-colors flex items-center justify-between gap-4"
            >
              <div>
                <div className="font-display font-bold text-sm text-[#0F2A44] dark:text-white">
                  {acc.label}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{acc.desc}</div>
                <div className="font-mono text-xs text-slate-400 mt-1">{acc.email}</div>
              </div>
              <span className="text-xs font-semibold text-orange-600 dark:text-orange-400 whitespace-nowrap">
                Tester →
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
