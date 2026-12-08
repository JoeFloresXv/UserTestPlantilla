import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { defaultMethod, enabledSections, profiles, profileOf, screenUrl, summarize, type Participant, type Rating, type Study, type StudyMeta, type Section } from "./studyModel";
import { downloadStudy, importStudy } from "./studyFiles";

export type Area = "prep" | "template" | "metrics" | "files";
export const areaLabels = { catalog: "Mis estudios", prep: "Preparación", template: "Entrevistas", metrics: "Resultados", files: "Archivos" } as const;

export function StudyNavigation({ area, go }: { area: Area | "catalog"; go: (a: Area | "catalog") => void }) {
  return <aside className="study-sidebar">
    <div className="study-brand">UserTest</div>
    <nav className="study-nav" aria-label="Espacio de investigación">
      {(Object.keys(areaLabels) as (keyof typeof areaLabels)[]).map(key =>
        <button type="button" key={key} aria-current={area === key ? "page" : undefined} onClick={() => go(key)}>{areaLabels[key]}</button>)}
    </nav>
  </aside>;
}

export function PageHeading({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <header className="study-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>
    {children && <div className="study-actions">{children}</div>}
  </header>;
}

export function Field({ name, children }: { name: string; children: ReactNode }) {
  return <label className="study-field">{name}{children}</label>;
}

const ratingColors: Record<Rating, string> = {
  1: "#c73842",
  2: "#d76524",
  3: "#d49813",
  4: "#72a932",
  5: "#26824f",
};

export function RatingSlider({ label, options, value, onChange }: {
  label: string;
  options: readonly { value: Rating; label: string }[];
  value?: Rating;
  onChange: (value: Rating) => void;
}) {
  const id = useId();
  const position = value ?? 3;
  const selected = options.find(option => option.value === value);
  const style = {
    "--rating-color": value ? ratingColors[value] : "#667a92",
    "--rating-position": `${(position - 1) * 25}%`,
  } as CSSProperties;

  return <div className="rating-slider" style={style}>
    <div className="rating-slider-header">
      <label htmlFor={id}>{label}</label>
      <span className="rating-slider-value">{selected ? `${selected.value} · ${selected.label}` : "Sin valorar"}</span>
    </div>
    <input
      id={id}
      type="range"
      min={1}
      max={5}
      step={1}
      value={position}
      aria-valuetext={selected ? `${selected.value} de 5, ${selected.label}` : "Sin valorar"}
      onChange={event => onChange(event.currentTarget.valueAsNumber as Rating)}
      onClick={() => { if (value === undefined) onChange(position); }}
      onKeyDown={event => {
        if (value !== undefined || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        onChange(position);
      }}
    />
    <div className="rating-slider-scale" aria-hidden="true">
      {options.map(option => <span key={option.value}>{option.value}</span>)}
    </div>
    <div className="rating-slider-labels">
      <span>{options[0]?.label}</span><span>{options[options.length - 1]?.label}</span>
    </div>
  </div>;
}

export function ScriptPreview({ section, sections, select }: { section?: Section; sections: Section[]; select: (id: string) => void }) {
  if (!section) return <section className="study-panel"><p>No hay secciones activas para mostrar.</p></section>;
  return <div className="study-columns">
    <section className="study-panel">
      <Field name="Sección del guion"><select value={section.id} onChange={e => select(e.target.value)}>
        {sections.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select></Field>
      {section.task && <div className="study-callout"><strong>Leer en voz alta</strong><p>{section.task}</p></div>}
      <h2>Preguntas de seguimiento</h2>
      {section.questions.length ? <ol>{section.questions.map(q => <li key={q.id}>{q.text}</li>)}</ol> : <p>No hay preguntas en esta sección.</p>}
    </section>
    <section className="study-panel">
      <h2>Solo para el moderador</h2>
      <h3>Criterio de logro</h3><p>{section.criterion || "Por definir"}</p>
      {section.context && <><h3>Contexto</h3><p>{section.context}</p></>}
      {section.screen && <><h3>Pantalla de prueba</h3><p>{section.screen.instructions}</p>
        {screenUrl(section.screen.url) && <a href={screenUrl(section.screen.url)} target="_blank" rel="noreferrer">{section.screen.name || "Abrir pantalla"}</a>}
      </>}
    </section>
  </div>;
}

export function Preparation({ meta, sections, onSave, onEdit, onStart }: {
  meta: StudyMeta; sections: Section[]; onSave: (m: StudyMeta) => Promise<boolean>; onEdit: (id?: string) => void; onStart: () => void;
}) {
  const [mode, setMode] = useState<"method" | "meta" | "preview" | null>(null);
  const [draft, setDraft] = useState(meta);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string>();
  const method = meta.method || defaultMethod;
  const working = draft.method || defaultMethod;
  const active = enabledSections(sections);
  const tasks = active.filter(s => s.tag !== "General");
  const withCriterion = tasks.filter(s => s.criterion?.trim()).length;
  const withScreen = active.filter(s => screenUrl(s.screen?.url)).length;
  const edit = (next: "method" | "meta") => { setDraft(meta); setMode(next); };

  if (mode === "preview") return <main className="study-page">
    <PageHeading title="Vista previa del guion" description="Comprueba qué leerá el moderador y qué queda como referencia interna.">
      <button onClick={() => setMode(null)}>Volver a preparación</button><button className="strong" onClick={onStart}>Ir a entrevistas</button>
    </PageHeading>
    <ScriptPreview sections={active} section={active.find(s => s.id === preview) || active[0]} select={setPreview}/>
  </main>;

  if (mode) return <main className="study-page">
    <PageHeading title={mode === "method" ? "Editar metodología" : "Editar ficha del estudio"} description="Mantén a mano los datos que ayudan a moderar y comparar entrevistas." />
    <form className="study-panel" onSubmit={async e => {
      e.preventDefault(); setBusy(true);
      try { if (await onSave(draft)) setMode(null); } finally { setBusy(false); }
    }}>
      {mode === "method" ? <>
        <Field name="Participantes previstos"><input type="number" min="1" required value={working.sample || ""} onChange={e => setDraft({ ...draft, method: { ...working, sample: Number(e.target.value) } })}/></Field>
        {([["audience", "Perfil objetivo"], ["testType", "Tipo de prueba"], ["measures", "Métricas evaluadas"], ["quotas", "Cuotas o segmentos"]] as const).map(([key, label]) =>
          <Field key={key} name={label}><input value={working[key]} onChange={e => setDraft({ ...draft, method: { ...working, [key]: e.target.value } })}/></Field>)}
      </> : ([["name", "Nombre del estudio"], ["flowName", "Flujo o funcionalidad"], ["description", "Objetivo del estudio"], ["creatorName", "Investigador"], ["teamName", "Equipo"]] as const).map(([key, label]) =>
        <Field key={key} name={label}><input required={key === "name"} value={draft[key]} onChange={e => setDraft({ ...draft, [key]: e.target.value })}/></Field>)}
      <div className="study-actions"><button type="button" onClick={() => setMode(null)}>Cancelar</button><button disabled={busy} className="strong">Guardar cambios</button></div>
    </form>
  </main>;

  return <main className="study-page">
    <PageHeading title={meta.name} description={meta.description || meta.flowName}><button className="strong" onClick={onStart}>Ir a entrevistas</button></PageHeading>
    <div className="study-columns">
      <div className="study-stack">
        <section className="study-panel"><header><h2>Ficha del estudio</h2><button onClick={() => edit("meta")}>Editar ficha</button></header>
          <dl className="study-values">
            <div><dt>Flujo</dt><dd>{meta.flowName || "Por definir"}</dd></div>
            <div><dt>Equipo</dt><dd>{meta.teamName || "Por definir"}</dd></div>
            <div><dt>Responsable</dt><dd>{meta.creatorName || "Por definir"}</dd></div>
          </dl>
        </section>
        <section className="study-panel"><header><h2>Guion de la entrevista</h2><button onClick={() => onEdit()}>Editar guion</button></header>
          <div className="study-rows">{sections.map(s => <div className="study-row" key={s.id}>
            <div><strong>{s.label}</strong><small>{s.enabled === false ? "Oculta" : s.optional ? "Opcional" : s.tag} · {s.questions.length} preguntas</small></div>
            <button onClick={() => onEdit(s.id)} aria-label={`Editar ${s.label}`}>Editar</button>
          </div>)}</div>
        </section>
      </div>
      <div className="study-stack">
        <section className="study-panel"><header><h2>Metodología</h2><button onClick={() => edit("method")}>Editar metodología</button></header>
          <dl className="study-values">
            <div><dt>Tipo</dt><dd>{method.testType || "Por definir"}</dd></div>
            <div><dt>Muestra prevista</dt><dd>{method.sample} participantes</dd></div>
            <div><dt>Evaluación</dt><dd>{method.measures || "Por definir"}</dd></div>
          </dl>{method.audience && <p>{method.audience}</p>}
        </section>
        <section className="study-panel"><h2>Antes de entrevistar</h2>
          <dl className="study-values">
            <div><dt>Tareas con criterio</dt><dd>{withCriterion} de {tasks.length}</dd></div>
            <div><dt>Pantallas de prueba</dt><dd>{withScreen} vinculadas</dd></div>
          </dl>
          {withCriterion < tasks.length && <p className="study-callout study-callout-warn">Hay tareas sin criterio de logro. Puedes completarlas en el guion.</p>}
          <button onClick={() => setMode("preview")}>Vista previa del guion</button>
        </section>
      </div>
    </div>
  </main>;
}

const average = (sum: number, n: number) => n ? (sum / n).toLocaleString("es-DO", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " / 5" : "—";

export function ResultsOverview({ study, onSession }: { study: Study; onSession: (p: Participant, sectionId: string) => void }) {
  const rows = study.sections.filter(s => s.tag !== "General").map(section => ({ section, ...summarize(section, study.participants) }));
  const total = rows.reduce((a, r) => ({ observed: a.observed + r.observed, independent: a.independent + r.independent, sum: a.sum + r.sum, rated: a.rated + r.rated }), { observed: 0, independent: 0, sum: 0, rated: 0 });
  const [selected, setSelected] = useState<string | null>(null);
  const section = rows.find(r => r.section.id === selected)?.section;
  const finding = rows.filter(r => r.observed > r.independent).sort((a, b) => a.independent / a.observed - b.independent / b.observed)[0];

  return <>
    <div className="study-cards">
      <section className="study-panel"><small>Entrevistas guardadas</small><strong>{study.participants.length} / {(study.meta.method || defaultMethod).sample}</strong><small>Respecto de la muestra prevista</small></section>
      <section className="study-panel"><small>Sin ayuda</small><strong>{total.observed ? `${Math.round(100 * total.independent / total.observed)} %` : "—"}</strong><small>{total.independent} de {total.observed} tareas observadas</small></section>
      <section className="study-panel"><small>Facilidad percibida</small><strong>{average(total.sum, total.rated)}</strong><small>{total.rated} valoraciones registradas</small></section>
    </div>
    <div className="study-columns">
      <section className="study-panel">
        <h2>Resultados por tarea</h2>
        {rows.length === 0 && <p>Agrega tareas al guion para comparar sus resultados.</p>}
        <div className="study-rows">{rows.map(r => <button className="study-row study-result-row" key={r.section.id} aria-pressed={selected === r.section.id} onClick={() => setSelected(r.section.id)}>
          <span><strong>{r.section.label}</strong><small>{r.observed ? `${r.independent}/${r.observed} sin ayuda` : "Sin observaciones"}{r.section.optional ? " · Opcional" : ""}</small></span>
          <span>{average(r.sum, r.rated)}</span>
        </button>)}</div>
        <p>Las tareas omitidas y sin observación quedan fuera del cálculo de logro.</p>
      </section>
      <section className="study-panel">
        <h2>Hallazgos</h2>
        {finding ? <><h3>{finding.section.label}</h3><p>{finding.observed - finding.independent} de {finding.observed} observaciones se completaron con ayuda o quedaron incompletas.</p>
          <button onClick={() => setSelected(finding.section.id)}>Ver evidencia</button>
        </> : <p>Cuando registres tareas con ayuda o incompletas, podrás consultar aquí la evidencia.</p>}
      </section>
    </div>
    {section && <section className="study-panel" aria-label="Evidencia por tarea">
      <header><div><small>Evidencia por tarea</small><h2>{section.label}</h2></div><button onClick={() => setSelected(null)}>Cerrar detalle</button></header>
      {study.participants.length === 0 && <p>No hay entrevistas para el perfil seleccionado.</p>}
      <div className="study-rows">{study.participants.map((p, i) => {
        const omitted = p.respuestas[`${section.id}_omision`];
        const note = p.respuestas[`${section.id}_notas`];
        const tags = p.respuestas[`${section.id}_etiquetas`];
        return <div className="study-row" key={p.id}>
          <div><strong>{p.sesion || p.nombre || `Participante ${i + 1}`}</strong>
            <small>{omitted ? `Omitida · ${omitted}` : p.outcomes?.[section.id] || "Sin observación"}{profileOf(p) ? ` · ${profiles[profileOf(p)!]}` : ""}{tags ? ` · ${tags}` : ""}</small>
            {note && <p>{note}</p>}
          </div><button onClick={() => onSession(p, section.id)}>Abrir sesión</button>
        </div>;
      })}</div>
    </section>}
  </>;
}

export function Files({ study, onImport, onPdf, pdf, busy }: {
  study: Study; onImport: (s: Study) => void; onPdf: (anonymous: boolean) => void; pdf: { url: string; filename: string } | null; busy: boolean;
}) {
  const [error, setError] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  return <main className="study-page">
    <PageHeading title="Archivos del estudio" description="Prepara un informe o guarda una copia editable para continuar el estudio en otro equipo." />
    <div className="study-columns">
      <div className="study-stack">
        <section className="study-panel"><h2>Informe PDF</h2><p>Incluye el guion o los resultados de las entrevistas guardadas.</p>
          <label className="study-check"><input type="checkbox" disabled={busy} checked={anonymous} onChange={e => setAnonymous(e.target.checked)} /> Usar códigos en lugar de nombres y edades</label>
          <div className="study-callout">{study.participants.length} entrevistas guardadas · {study.sections.length} secciones. Revisa las notas antes de compartir el PDF.</div>
          <div className="study-actions"><button className="strong" onClick={() => onPdf(anonymous)} disabled={busy}>{busy ? "Preparando…" : "Preparar PDF"}</button>
            {pdf && !busy && <a className="study-button" href={pdf.url} download={pdf.filename}>Descargar PDF</a>}
          </div>
        </section>
        <section className="study-panel"><h2>Copia editable JSON</h2><p>Incluye ficha, metodología, pantallas, guion y entrevistas guardadas.</p>
          <button onClick={() => downloadStudy(study)}>Exportar estudio</button>
        </section>
      </div>
      <section className="study-panel"><h2>Importar un estudio</h2><p>La copia se abrirá como un estudio independiente.</p>
        <Field name="Seleccionar archivo JSON"><input type="file" accept=".json,application/json" onChange={async e => {
          const input = e.currentTarget; const file = input.files?.[0]; if (!file) return;
          setError("");
          try { onImport(await importStudy(file)); } catch { setError("Selecciona una copia JSON válida exportada desde Archivos."); } finally { input.value = ""; }
        }}/></Field>
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  </main>;
}
