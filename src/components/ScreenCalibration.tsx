import { useState } from 'react';
import { Check, CreditCard, Minus, Plus, Ruler } from 'lucide-react';
import { CARD_HEIGHT_MM, CARD_WIDTH_MM, DEFAULT_PX_PER_MM } from '../lib/screenBoard';
import { formatNumber } from '../lib/materials';

interface Props {
  initial: number | null;
  onSave: (pxPerMm: number) => void;
  onCancel?: () => void;
}

/**
 * Calibração da tela: o usuário encosta um cartão de tamanho padrão (crédito/débito)
 * ou uma régua na tela e ajusta até as medidas coincidirem.
 */
export function ScreenCalibration({ initial, onSave, onCancel }: Props) {
  const [v, setV] = useState(initial ?? DEFAULT_PX_PER_MM * 1.6);
  const [mode, setMode] = useState<'card' | 'ruler'>('card');
  const step = (d: number) => setV((x) => Math.max(1, Math.min(30, +(x + d).toFixed(3))));
  // Cartão em pé: o lado menor (53,98 mm) cabe na largura de qualquer celular.
  const cardW = CARD_HEIGHT_MM * v;
  const cardH = CARD_WIDTH_MM * v;
  const rulerMm = Math.max(10, Math.min(100, Math.floor((window.innerWidth - 40) / v / 10) * 10));

  return (
    <div className="fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-ink-950 px-4 pt-4 text-slate-100" role="dialog" aria-label="Calibrar tela">
      <h2 className="text-lg font-semibold">Calibrar a tela</h2>
      <p className="mt-1 shrink-0 text-sm text-ink-300">
        Para a grade aparecer no tamanho real das miçangas, ajuste a medida abaixo até ela coincidir com um objeto de tamanho conhecido.
        A calibração fica salva neste aparelho.
      </p>
      <div className="mt-3 flex shrink-0 gap-2">
        <button className={`chip ${mode === 'card' ? 'chip-on' : ''}`} onClick={() => setMode('card')}>
          <CreditCard size={14} /> Cartão
        </button>
        <button className={`chip ${mode === 'ruler' ? 'chip-on' : ''}`} onClick={() => setMode('ruler')}>
          <Ruler size={14} /> Régua
        </button>
      </div>

      <div className="my-5 flex shrink-0 items-start">
        {mode === 'card' ? (
          <div>
            <div
              className="rounded-[3mm] border-2 border-electric-400 bg-electric/10"
              style={{ width: cardW, height: cardH, borderRadius: 3.2 * v }}
              data-testid="calib-card"
            />
            <p className="mt-2 text-xs text-ink-300">
              Encoste um cartão de crédito ou débito, em pé, no canto superior esquerdo do retângulo. Basta ajustar até a largura coincidir com o lado menor do cartão.
            </p>
          </div>
        ) : (
          <div>
            <div className="relative h-14 border-b-2 border-electric-400" style={{ width: rulerMm * v }}>
              {Array.from({ length: rulerMm + 1 }).map((_, mm) => (
                <span
                  key={mm}
                  className="absolute bottom-0 w-px bg-slate-200"
                  style={{ left: mm * v, height: mm % 10 === 0 ? 28 : mm % 5 === 0 ? 18 : 10 }}
                />
              ))}
              {Array.from({ length: rulerMm / 10 + 1 }).map((_, cm) => (
                <span key={cm} className="absolute top-0 -translate-x-1/2 text-xs" style={{ left: cm * 10 * v }}>
                  {cm}
                </span>
              ))}
            </div>
            <p className="mt-2 text-xs text-ink-300">Encoste uma régua: cada número é 1 cm. Ajuste até as marcas coincidirem ({rulerMm / 10} cm).</p>
          </div>
        )}
      </div>

      <div className="sticky bottom-0 -mx-4 mt-auto shrink-0 border-t border-ink-700 bg-ink-950/95 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
      <div className="flex items-center gap-2">
        <button className="btn btn-lg w-14 px-0" onClick={() => step(-0.1)} aria-label="Diminuir bastante">
          <Minus size={18} /><Minus size={18} className="-ml-3" />
        </button>
        <button className="btn btn-lg w-14 px-0" onClick={() => step(-0.01)} aria-label="Diminuir">
          <Minus size={18} />
        </button>
        <input
          type="range"
          min={1}
          max={20}
          step={0.01}
          value={v}
          onChange={(e) => setV(+e.target.value)}
          className="flex-1"
          aria-label="Pixels por milímetro"
        />
        <button className="btn btn-lg w-14 px-0" onClick={() => step(0.01)} aria-label="Aumentar">
          <Plus size={18} />
        </button>
        <button className="btn btn-lg w-14 px-0" onClick={() => step(0.1)} aria-label="Aumentar bastante">
          <Plus size={18} /><Plus size={18} className="-ml-3" />
        </button>
      </div>
      <p className="mt-1 text-xs text-ink-400">{formatNumber(v, 2)} px por mm</p>

      <div className="mt-2 flex gap-2">
        {onCancel && (
          <button className="btn btn-lg flex-1" onClick={onCancel}>
            Cancelar
          </button>
        )}
        <button className="btn btn-primary btn-lg flex-1" onClick={() => onSave(v)}>
          <Check size={20} /> Salvar calibração
        </button>
      </div>
      </div>
    </div>
  );
}
