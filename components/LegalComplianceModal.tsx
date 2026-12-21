import React, { useState } from 'react';
import { CheckCircle2, FileText, Scale, ShieldCheck, AlertTriangle, X } from 'lucide-react';
import { getUiCopy } from '../data/uiTranslations';
import { Language } from '../types';

interface LegalComplianceModalProps {
  isOpen: boolean;
  onClose: () => void;
  privateLocalMode: boolean;
  language?: Language;
}

type LegalTab = 'privacy' | 'terms' | 'thirdparty' | 'gumroad';

const THIRD_PARTY_LICENSES = [
  { name: 'React & React DOM', license: 'MIT License', owner: 'Meta Platforms, Inc.' },
  { name: 'Recharts', license: 'MIT License', owner: 'Recharts Group' },
  { name: 'Lucide React', license: 'ISC License', owner: 'Lucide Contributors' },
  { name: 'Tailwind CSS', license: 'MIT License', owner: 'Tailwind Labs, Inc.' },
  { name: 'Express / CORS / TSX', license: 'MIT License', owner: 'OpenJS / Contributors' },
  { name: 'dotenv', license: 'BSD-2-Clause', owner: 'Motdotla' },
  { name: '@google/genai', license: 'Apache-2.0', owner: 'Google LLC' },
];

export const LegalComplianceModal: React.FC<LegalComplianceModalProps> = ({
  isOpen,
  onClose,
  privateLocalMode,
  language = 'es',
}) => {
  const [tab, setTab] = useState<LegalTab>('privacy');

  if (!isOpen) return null;
  const ui = getUiCopy(language).legal;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-6 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Scale size={18} className="text-guardian-600 dark:text-guardian-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {ui.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={ui.closeAria}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-6 pt-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap gap-1 pb-3">
            {[
              { id: 'privacy' as LegalTab, label: ui.tabPrivacy },
              { id: 'terms' as LegalTab, label: ui.tabTerms },
              { id: 'thirdparty' as LegalTab, label: ui.tabThirdParty },
              { id: 'gumroad' as LegalTab, label: ui.tabGumroad },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-guardian-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-6 text-sm text-slate-600 dark:text-slate-300 leading-relaxed space-y-4">
          {tab === 'privacy' && (
            <>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400" />
                  Estado actual: {privateLocalMode ? 'Modo Local 100% Privado (activo)' : 'Modo Conectado bajo demanda'}
                </div>
                <p className="text-xs mt-1">
                  No utilizamos cookies publicitarias, analítica de terceros ni píxeles de rastreo. Todo tu historial, dominios, checklists y CSV importados se almacenan únicamente en tu navegador (`localStorage`).
                </p>
              </div>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                1. Modo Local 100% Privado
              </h3>
              <p>
                Cuando activas el Modo Local 100% Privado en Ajustes, la aplicación bloquea por completo cualquier solicitud saliente a internet: no se ejecutan consultas automáticas al inicio, ni envíos a servicios de IA, ni peticiones externas a PageSpeed o <span className="font-mono">/ads.txt</span>. Puedes seguir usando la comparativa de plataformas, el gestor de dominios, el validador local de <span className="font-mono">ads.txt</span>, el importador CSV de Google Search Console y tu historial offline.
              </p>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                2. Modo Conectado (solo cuando lo autorizas)
              </h3>
              <ul className="list-disc pl-5 space-y-1">
                <li><strong>Auditorías y Analizador de Anuncios</strong>: Los prompts, URLs o textos introducidos se procesan en el servidor mediante Google Gemini API con almacenamiento desactivado en la sesión (`store: false`).</li>
                <li><strong>Google PageSpeed Insights</strong>: La URL enviada se consulta contra la API pública de Google para obtener métricas Lighthouse/Core Web Vitals.</li>
                <li><strong>Verificación de ads.txt</strong>: El servidor realiza únicamente una lectura HTTP GET al archivo público `/ads.txt` del dominio indicado.</li>
              </ul>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                3. Derechos de usuario (RGPD / CCPA)
              </h3>
              <p>
                Puedes eliminar en cualquier momento el 100% de tus datos locales desde el botón de borrar historial y dominios en Ajustes o limpiando el almacenamiento del navegador.
              </p>
            </>
          )}

          {tab === 'terms' && (
            <>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                1. Naturaleza independiente del servicio
              </h3>
              <p>
                Esta aplicación es una herramienta independiente de análisis educativo y estratégico. No está afiliada, patrocinada ni avalada por Google LLC, Meta Platforms, Inc., Ezoic, Mediavine, Raptive ni Taboola.
              </p>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                2. Sin garantía de aprobación o ingresos
              </h3>
              <p>
                Las auditorías, comparativas de RPM/CPC y planes de acción son estimaciones informativas basadas en buenas prácticas y referencias públicas de mercado. No garantizan la aprobación en Google AdSense ni en otras redes, ni un nivel específico de ingresos publicitarios o ventas.
              </p>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                3. Uso responsable y cumplimiento
              </h3>
              <p>
                El usuario garantiza que únicamente auditará dominios de su propiedad o sobre los que posea autorización. Queda prohibido el uso de la herramienta para tráfico inválido, elusión de políticas o actividades ilícitas.
              </p>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                4. Licencia comercial y uso en plataformas como Gumroad
              </h3>
              <p>
                Cada compra concede una licencia individual o comercial según el plan elegido por el creador para usar la herramienta, sin redistribuir ni revender el código fuente sin autorización escrita del autor.
              </p>
            </>
          )}

          {tab === 'thirdparty' && (
            <>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                Descargo sobre marcas registradas de terceros
              </h3>
              <p>
                Google®, Google AdSense™, Google Ads™, Google Search Console™ y PageSpeed Insights™ son marcas comerciales de Google LLC. Facebook®, Instagram® y Meta Audience Network™ son marcas comerciales de Meta Platforms, Inc. Ezoic™, Mediavine®, Journey™, Raptive™ y Taboola® pertenecen a sus respectivos titulares y se mencionan únicamente con fines informativos y comparativos legítimos (nominative fair use).
              </p>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 pt-2">
                Licencias de software de código abierto incluidas
              </h3>
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2 px-3">Librería</th>
                      <th className="py-2 px-3">Licencia</th>
                      <th className="py-2 px-3">Titular</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {THIRD_PARTY_LICENSES.map((pkg) => (
                      <tr key={pkg.name}>
                        <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">{pkg.name}</td>
                        <td className="py-2 px-3 font-mono">{pkg.license}</td>
                        <td className="py-2 px-3">{pkg.owner}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-slate-500">
                Todas las librerías anteriores emplean licencias permisivas (MIT, ISC, BSD-2 y Apache-2.0) que permiten distribución comercial manteniendo este aviso de atribución.
              </p>
            </>
          )}

          {tab === 'gumroad' && (
            <div className="space-y-4">
              <div className="space-y-2.5">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400" />
                  Requisitos técnicos y legales ya cumplidos en la app
                </h3>
                <ul className="list-disc pl-5 space-y-1 text-xs">
                  <li>URL por defecto neutral (`https://example.com/`), sin apuntar a dominios ajenos.</li>
                  <li>Política de privacidad, términos y avisos de marcas/licencias accesibles desde el pie de página.</li>
                  <li>Modo Local 100% Privado disponible para usuarios que no desean enviar datos online.</li>
                  <li>Dependencias auditadas con 0 vulnerabilidades conocidas y licencias permisivas comerciales.</li>
                  <li>Verificación `ads.txt` protegida frente a direcciones locales o internas.</li>
                  <li>Claves API aisladas únicamente en el servidor (`process.env`).</li>
                </ul>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400" />
                  Pasos que debes completar antes de vender en Gumroad
                </h3>
                <ul className="list-disc pl-5 space-y-1 text-xs">
                  <li><strong>Marca y dominio propios</strong>: Aunque citar &ldquo;AdSense&rdquo; de forma descriptiva es habitual, para comercializarlo masivamente conviene usar un nombre propio (ej: &ldquo;DUVI Ad Compliance Studio — compatible con AdSense&rdquo;) para evitar confusión de marca con Google LLC.</li>
                  <li><strong>Correo de soporte y política de reembolsos</strong>: Publica tu email real de atención al cliente y tus condiciones de devolución en la ficha de Gumroad.</li>
                  <li><strong>Modelo de claves API</strong>: Si vendes acceso alojado (SaaS), mantén la facturación de API bajo tu propio backend; si vendes el paquete descargable, ofrece el Modo Local 100% Privado sin API y documenta que cada comprador debe configurar su propia clave en su servidor.</li>
                  <li><strong>Impuestos y facturación</strong>: Configura tus datos fiscales en Gumroad (que actúa como Merchant of Record para IVA/VAT en muchos países).</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <FileText size={13} />
            Última revisión legal interna: Diciembre 2026
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium cursor-pointer"
          >
            {ui.understood}
          </button>
        </div>
      </div>
    </div>
  );
};
