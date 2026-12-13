import { useMemo, useState } from 'react';
import { BookOpen, Check, ChevronLeft, ChevronRight, Circle, X } from 'lucide-react';
import type { Project } from '../types';
import { moduleByType } from '../modules/registry';

type Link = { from: [string, string]; to: [string, string] };
type Step = { title: string; instructions: string[]; links?: Link[]; probes?: Partial<Record<'CH1' | 'CH2' | 'CH3' | 'CH4', [string, string]>>; question?: string };
type Sheet = { id: string; title: string; group: string; summary: string; steps: Step[] };
const master: [string, string] = ['bottom.masterSignals', '2kHz_SINE'];
const carrier: [string, string] = ['bottom.masterSignals', '100kHz_SINE'];
const sheets: Sheet[] = [
  { id: 'dsbsc', title: 'DSB-SC Modulation', group: 'Analog communication', summary: 'Build a double-sideband suppressed-carrier modulator and inspect its real output.', steps: [
    { title: 'Build the modulator', instructions: ['Patch the 2.083 kHz message and 100 kHz carrier into the upper Multiplier.', 'Use the two AC inputs to multiply the signals.'], links: [{ from: master, to: ['top.multiplier.upper', 'X_AC'] }, { from: carrier, to: ['top.multiplier.upper', 'Y_AC'] }], probes: { CH1: master, CH2: ['top.multiplier.upper', 'kXY'] } },
    { title: 'Inspect the waveforms', instructions: ['Check that CH1 shows the message and CH2 shows the modulated signal.', 'Adjust TIME/DIV and V/DIV on the oscilloscope to see the carrier envelope.'], links: [{ from: master, to: ['scope.CH1', 'IN'] }, { from: ['top.multiplier.upper', 'kXY'], to: ['scope.CH2', 'IN'] }], probes: { CH1: master, CH2: ['top.multiplier.upper', 'kXY'] }, question: 'Why does the DSB-SC envelope not trace the message waveform?' },
    { title: 'Try a speech message', instructions: ['Enable MIC in the top bar to grant microphone access.', 'Replace the 2 kHz source lead with SPEECH OUT, then observe how the output changes.'], links: [{ from: ['bottom.speech', 'OUT'], to: ['top.multiplier.upper', 'X_AC'] }] },
  ] },
  { id: 'am', title: 'AM Modulation', group: 'Analog communication', summary: 'Add a DC bias to a message, then multiply it by a carrier to create AM.', steps: [
    { title: 'Create a biased message', instructions: ['Connect the 2.083 kHz sine and Variable DCV to the two Adder inputs.', 'The Adder inverts its weighted sum; vary its G and g controls on the panel.'], links: [{ from: master, to: ['top.adder', 'A'] }, { from: ['bottom.variableDcv', 'VDC'], to: ['top.adder', 'B'] }], probes: { CH1: ['top.adder', 'GA+gB'] } },
    { title: 'Generate the AM signal', instructions: ['Patch the Adder output and 100 kHz carrier into the upper Multiplier.', 'Probe the message on CH1 and the AM waveform on CH2.'], links: [{ from: ['top.adder', 'GA+gB'], to: ['top.multiplier.upper', 'X_DC'] }, { from: carrier, to: ['top.multiplier.upper', 'Y_DC'] }, { from: ['top.multiplier.upper', 'kXY'], to: ['scope.CH2', 'IN'] }], probes: { CH1: ['top.adder', 'GA+gB'], CH2: ['top.multiplier.upper', 'kXY'] }, question: 'How does changing the message amplitude affect the modulation depth?' },
  ] },
  { id: 'am-detection', title: 'AM Envelope Detection', group: 'Analog communication', summary: 'Recover a baseband message from an AM signal with rectification and RC smoothing.', steps: [
    { title: 'Build an AM source', instructions: ['Create a biased 2 kHz message with the Adder.', 'Feed the Adder output and 100 kHz carrier into the upper Multiplier.'], links: [{ from: master, to: ['top.adder', 'A'] }, { from: ['bottom.variableDcv', 'VDC'], to: ['top.adder', 'B'] }, { from: ['top.adder', 'GA+gB'], to: ['top.multiplier.upper', 'X_DC'] }, { from: carrier, to: ['top.multiplier.upper', 'Y_DC'] }], probes: { CH1: ['top.adder', 'GA+gB'], CH2: ['top.multiplier.upper', 'kXY'] } },
    { title: 'Rectify and smooth', instructions: ['Connect the AM output through RECTIFIER and then RC LPF.', 'Compare the original message with the recovered envelope on the scope.'], links: [{ from: ['top.multiplier.upper', 'kXY'], to: ['top.rectifier', 'IN'] }, { from: ['top.rectifier', 'OUT'], to: ['top.utilities.rc', 'IN'] }, { from: ['top.utilities.rc', 'OUT'], to: ['scope.CH2', 'IN'] }], probes: { CH1: ['top.adder', 'GA+gB'], CH2: ['top.utilities.rc', 'OUT'] }, question: 'What differences do you observe between the original message and recovered output?' },
  ] },
  { id: 'pcm', title: 'PCM Encoding', group: 'Sampling and pulse modulation', summary: 'Connect a PCM encoder to the trainer clock and inspect frame sync and serial data.', steps: [
    { title: 'Clock the encoder', instructions: ['Set the PCM ENCODER mode switch to PCM on the panel.', 'Connect the 8.333 kHz digital reference to CLK and GND to INPUT1 (use the Variable DCV GND socket).'], links: [{ from: ['bottom.masterSignals', '8kHz_DIGITAL'], to: ['bottom.pcmEncoder', 'CLK'] }, { from: ['bottom.variableDcv', 'VDC'], to: ['bottom.pcmEncoder', 'INPUT1'] }], probes: { CH1: ['bottom.pcmEncoder', 'FS'] } },
    { title: 'Inspect the digital frame', instructions: ['Probe PCM DATA on CH2 and FS on CH1.', 'Adjust the scope timebase until you can see multiple clock bits in a frame.'], links: [{ from: ['bottom.pcmEncoder', 'PCM_DATA'], to: ['scope.CH2', 'IN'] }], probes: { CH1: ['bottom.pcmEncoder', 'FS'], CH2: ['bottom.pcmEncoder', 'PCM_DATA'] }, question: 'What does the frame-sync signal tell you about the serial data?' },
  ] },
];
const externalSheetFiles = import.meta.glob('../content/lab-sheets/*.json', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const externalSheetIds = new Set<string>();
const externalSheets: Sheet[] = Object.entries(externalSheetFiles).flatMap(([path, raw]) => {
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a JSON object.');
    const sheet = value as Partial<Sheet>;
    if (typeof sheet.id !== 'string' || !sheet.id.trim() || typeof sheet.title !== 'string' || !sheet.title.trim() || typeof sheet.group !== 'string' || !sheet.group.trim() || typeof sheet.summary !== 'string' || !Array.isArray(sheet.steps) || !sheet.steps.length) throw new Error('Required fields: id, title, group, summary, and non-empty steps.');
    for (const step of sheet.steps) {
      if (!step || typeof step.title !== 'string' || !Array.isArray(step.instructions) || !step.instructions.every((line) => typeof line === 'string')) throw new Error('Each step needs a title and string instructions array.');
      for (const link of step.links ?? []) if (!Array.isArray(link.from) || link.from.length !== 2 || !Array.isArray(link.to) || link.to.length !== 2) throw new Error('Each link endpoint must contain module ID and port name.');
      for (const [channel, endpoint] of Object.entries(step.probes ?? {})) if (!['CH1', 'CH2', 'CH3', 'CH4'].includes(channel) || !Array.isArray(endpoint) || endpoint.length !== 2) throw new Error('Probe entries need CH1–CH4 and a two-part endpoint.');
    }
    if (sheets.some((item) => item.id === sheet.id) || externalSheetIds.has(sheet.id)) throw new Error(`Duplicate lab sheet id “${sheet.id}”.`);
    externalSheetIds.add(sheet.id);
    return [sheet as Sheet];
  } catch (error) {
    console.warn(`Ignoring invalid lab sheet ${path}:`, error);
    return [];
  }
});
const allSheets = [...sheets, ...externalSheets];
const label = (project: Project, endpoint: [string, string]) => {
  const [moduleId, port] = endpoint;
  if (moduleId.startsWith('scope.')) return `${moduleId.slice(6)} input`;
  const instance = project.modules.find((item) => item.id === moduleId);
  const def = instance ? moduleByType.get(instance.type) : undefined;
  return `${def?.shortName ?? moduleId} · ${port.replaceAll('_', ' ')}`;
};
const matches = (project: Project, link: Link) => project.connections.some((c) => c.sourceModuleId === link.from[0] && c.sourcePort === link.from[1] && c.targetModuleId === link.to[0] && c.targetPort === link.to[1]);
const probeKey = (p: [string, string]) => `${p[0]}:${p[1]}`;
const stepComplete = (project: Project, step: Step) => {
  const linksOk = (step.links ?? []).every((link) => matches(project, link));
  const probesOk = Object.entries(step.probes ?? {}).every(([channel, endpoint]) => project.instruments.scopeChannels.find((item) => item.id === channel)?.sourceKey === probeKey(endpoint as [string, string]));
  return linksOk && probesOk && ((step.links?.length ?? 0) + Object.keys(step.probes ?? {}).length > 0);
};

export function LabSheets({ project, open, onClose, onExperiment }: { project: Project; open: boolean; onClose: () => void; onExperiment: (id: string | null, step: number) => void }) {
  const [selected, setSelected] = useState<string | null>(project.experiment.id);
  const sheet = allSheets.find((item) => item.id === selected) ?? null;
  const stepIndex = sheet ? Math.min(project.experiment.id === sheet.id ? project.experiment.step : 0, sheet.steps.length - 1) : 0;
  const step = sheet?.steps[stepIndex];
  const checks = useMemo(() => {
    if (!step) return [];
    const wireChecks = (step.links ?? []).map((link) => ({ kind: 'Patch lead', label: `${label(project, link.from)} → ${label(project, link.to)}`, ok: matches(project, link) }));
    const probeChecks = Object.entries(step.probes ?? {}).map(([channel, endpoint]) => {
      const actual = project.instruments.scopeChannels.find((item) => item.id === channel)?.sourceKey ?? '';
      return { kind: 'Scope probe', label: `${channel} → ${label(project, endpoint as [string, string])}`, ok: actual === probeKey(endpoint as [string, string]) };
    });
    return [...wireChecks, ...probeChecks];
  }, [project, step]);
  const allDone = checks.length > 0 && checks.every((check) => check.ok);
  if (!open) return null;
  const selectSheet = (id: string | null) => { setSelected(id); onExperiment(id, 0); };
  const goStep = (index: number) => { if (sheet) onExperiment(sheet.id, index); };
  return <div className="sheet-overlay" role="dialog" aria-modal="true" aria-label="Lab sheets">
    <button className="sheet-scrim" aria-label="Close Lab Sheets" onClick={onClose} />
    <aside className="lab-sheet-drawer">
      <div className="sheet-drawer-head"><div className="sheet-title-mark"><BookOpen size={17} /></div><div><span className="eyebrow">GUIDED EXPERIMENTS</span><h2>Lab Sheets</h2></div><button className="icon-button" aria-label="Close" onClick={onClose}><X size={17} /></button></div>
      {!sheet ? <div className="sheet-list">{[...new Set(allSheets.map((item) => item.group))].map((group) => <section key={group}><h3>{group}</h3>{allSheets.filter((item) => item.group === group).map((item) => <button className="sheet-list-item" key={item.id} onClick={() => selectSheet(item.id)}><span className="sheet-list-icon"><BookOpen size={15} /></span><span><strong>{item.title}</strong><small>{item.steps.length} guided steps · {item.summary}</small></span><ChevronRight size={15} /></button>)}</section>)}</div> : <>
      <div className="sheet-content"><button className="sheet-back" onClick={() => selectSheet(null)}><ChevronLeft size={14} /> All lab sheets</button><div className="sheet-exp-title"><span className="eyebrow">{sheet.group.toUpperCase()}</span><h3>{sheet.title}</h3><p>{sheet.summary}</p></div>
        <div className="sheet-stepper" aria-label="Experiment steps">{sheet.steps.map((item, index) => { const status = stepComplete(project, item); return <button key={item.title} className={`${index === stepIndex ? 'current' : ''} ${status ? 'complete' : ''}`} onClick={() => goStep(index)} aria-label={`Step ${index + 1}${status ? ', complete' : ''}`}><span>{status ? <Check size={13} /> : index + 1}</span></button>; })}</div>
        <div className="sheet-step-heading"><span>STEP {stepIndex + 1} OF {sheet.steps.length}</span><h4>{step?.title}</h4></div>
        <ol className="sheet-instructions">{step?.instructions.map((text, index) => <li key={index}><span>{index + 1}</span><p>{text}</p></li>)}</ol>
        {step?.question && <div className="sheet-question"><strong>Think about it</strong><p>{step.question}</p><textarea key={`${sheet.id}-${stepIndex}`} aria-label="Your lab notes" placeholder="Write your observation…" onChange={(event) => localStorage.setItem(`lab-note-${sheet.id}-${stepIndex}`, event.target.value)} defaultValue={localStorage.getItem(`lab-note-${sheet.id}-${stepIndex}`) ?? ''} /></div>}
        {checks.length > 0 && <section className="sheet-checks"><div className="sheet-check-title"><strong>Live circuit check</strong><span className={allDone ? 'check-ready' : ''}>{allDone ? 'STEP READY' : `${checks.filter((item) => item.ok).length}/${checks.length} matched`}</span></div><ul>{checks.map((item, index) => <li key={`${item.kind}-${index}`} className={item.ok ? 'matched' : ''}><span className="check-status">{item.ok ? <Check size={12} /> : <Circle size={11} />}</span><span><small>{item.kind}</small>{item.label}</span></li>)}</ul><p>{allDone ? 'Great work — your circuit matches this step.' : 'Patch the missing lead(s) and scope probe(s). This checklist updates as you work.'}</p></section>}
      </div><div className="sheet-footer"><button className="subtle-button" onClick={() => goStep(Math.max(0, stepIndex - 1))} disabled={stepIndex === 0}><ChevronLeft size={14} /> Previous</button><button className="open-project-button" onClick={() => goStep(Math.min(sheet.steps.length - 1, stepIndex + 1))} disabled={stepIndex === sheet.steps.length - 1}>Next <ChevronRight size={14} /></button></div>
      </>}
    </aside>
  </div>;
}
