import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { UseTheme } from "../contexts/ThemeContext";

/* ══════════════════════════════════════════════════════════════
   EnterpriseTeam — pestaña "Equipo" del panel de empresa (solo el titular)
   - Clave de firma de 4 dígitos (se pide en cada acción principal)
   - Logo de la empresa (Cloudinary firmado, reemplaza el anterior)
   - Hasta 2 cuentas más, con las pestañas que ve cada una
   Todo se valida en el servidor: esta pantalla solo arma los pedidos.
   También exporta el tipo y el fetch del contexto que usan los demás tabs.
══════════════════════════════════════════════════════════════ */

const API = import.meta.env.VITE_API_URL;

// ─── Contexto de la sesión de empresa (lo usan VacancyManager, PostuladosTab, UsersDatabase) ──
export type EnterpriseSection = "vacancy" | "postulados" | "users";

export interface EnterprisePlanData {
  enterprisePlan:       string | null;
  enterprisePlanExpiry: string | null;
  vacancyLimit:         number | null;
  vacanciesUsed:        number;
  purchases:            string[];
  purchaseExpiry:       Record<string, string>;
}

export interface EnterpriseContextData {
  role:          "owner" | "member";
  sections:      EnterpriseSection[];
  company:       { name: string | null; logo: string | null };
  plan:          EnterprisePlanData;
  pinConfigured: boolean;
}

export async function fetchEnterpriseContext(): Promise<EnterpriseContextData> {
  const { data } = await axios.get(`${API}/api/enterprise/me`, { withCredentials: true, timeout: 10000 });
  return data as EnterpriseContextData;
}

export const SECTION_LABELS: Record<EnterpriseSection, string> = {
  vacancy:    "Vacantes",
  postulados: "Postulados",
  users:      "Usuarios",
};

const SECTION_ORDER: EnterpriseSection[] = ["vacancy", "postulados", "users"];

// Qué hace cada pestaña (se muestra debajo de cada casilla)
const SECTION_HINTS: Record<EnterpriseSection, string> = {
  vacancy:    "Publicar y editar vacantes",
  postulados: "Ver postulantes y sus CV",
  users:      "Buscar en la base de candidatos",
};

// Orden fijo y sin repetidos
const sortSections = (list: EnterpriseSection[]) => SECTION_ORDER.filter(s => list.includes(s));

const sectionsText = (list: EnterpriseSection[]) =>
  list.length === SECTION_ORDER.length ? "todo el panel" : sortSections(list).map(s => SECTION_LABELS[s]).join(", ");

// ─── Casillas de secciones ────────────────────────────────────────────────────
// Siempre queda al menos una marcada (el servidor también lo exige)
function SectionChecks({
  value, onChange, disabled, idPrefix,
}: {
  value:     EnterpriseSection[];
  onChange:  (next: EnterpriseSection[]) => void;
  disabled?: boolean;
  idPrefix:  string;
}) {
  const toggle = (s: EnterpriseSection) => {
    const next = value.includes(s) ? value.filter(x => x !== s) : [...value, s];
    if (next.length === 0) return;
    onChange(sortSections(next));
  };

  return (
    <div className="et-checks" role="group" aria-label="Secciones que puede ver">
      {SECTION_ORDER.map(s => {
        const checked = value.includes(s);
        const isLast  = checked && value.length === 1;
        return (
          <label key={s} htmlFor={`${idPrefix}-${s}`} className={`et-check${checked ? " is-on" : ""}${disabled ? " is-disabled" : ""}`} title={isLast ? "Tiene que ver al menos una sección" : undefined}>
            <input
              id={`${idPrefix}-${s}`}
              type="checkbox"
              checked={checked}
              onChange={() => toggle(s)}
              disabled={disabled || isLast}
            />
            <span className="et-check-box" aria-hidden="true" />
            <span className="et-check-text">
              <b>{SECTION_LABELS[s]}</b>
              <span>{SECTION_HINTS[s]}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

// ─── Tipos del equipo ─────────────────────────────────────────────────────────
interface TeamMember {
  uid:       string | null;
  email:     string;
  name:      string;
  sections:  EnterpriseSection[];
  status:    "pending" | "active" | "banned";
  createdAt: string;
  bannedAt:  string | null;
}

interface TeamLogEntry { at: string; action: string; targetEmail: string | null; result: string }

interface TeamData {
  members:        TeamMember[];
  maxMembers:     number;
  pinConfigured:  boolean;
  pinLockedUntil: string | null;
  log:            TeamLogEntry[];
}

const LOG_LABELS: Record<string, string> = {
  pin_create:           "Creó la clave de firma",
  pin_change:           "Cambió la clave de firma",
  member_create:        "Creó una cuenta",
  member_sections:      "Cambió permisos",
  member_ban:           "Baneó una cuenta",
  member_unban:         "Desbaneó una cuenta",
  member_delete:        "Eliminó una cuenta",
  member_resend_invite: "Reenvió el mail de acceso",
  logo_change:          "Cambió el logo",
};

const RESULT_LABELS: Record<string, string> = {
  success:      "",
  pin_invalid:  "clave incorrecta",
  pin_locked:   "clave bloqueada",
  bad_password: "contraseña incorrecta",
  email_taken:  "mail no disponible",
  error:        "error",
};

const MAX_LOGO_BYTES = 5 * 1024 * 1024;
const LOGO_TYPES     = ["image/png", "image/jpeg", "image/webp"];

const errMsg = (err: any, fallback: string) =>
  (typeof err?.response?.data?.message === "string" && err.response.data.message) || fallback;

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

const onlyDigits = (v: string) => v.replace(/\D/g, "").slice(0, 4);

// ─── Diálogo de clave de firma ────────────────────────────────────────────────
// onSubmit devuelve un mensaje de error para mostrar, o null si salió bien
interface PinRequest {
  title:       string;
  description: string;
  danger?:     boolean;
  run:         (pin: string) => Promise<string | null>;
}

function PinDialog({ request, onClose }: { request: PinRequest; onClose: () => void }) {
  const [pin, setPin]         = useState("");
  const [busy, setBusy]       = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const inputRef              = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || pin.length !== 4) return;
    setBusy(true);
    setError(null);
    const failure = await request.run(pin);
    setPin(""); // la clave nunca queda en memoria después del intento
    setBusy(false);
    if (failure) setError(failure);
    else onClose();
  };

  return (
    <div className="et-overlay" onClick={() => !busy && onClose()}>
      <form
        className="et-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="et-pin-title"
        onClick={e => e.stopPropagation()}
        onSubmit={submit}
      >
        <span className="et-eyebrow">Clave de firma</span>
        <h3 id="et-pin-title" className="et-dialog-title">{request.title}</h3>
        <p className="et-dialog-text">{request.description}</p>
        <input
          ref={inputRef}
          className="et-input et-input--pin"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          value={pin}
          onChange={e => setPin(onlyDigits(e.target.value))}
          placeholder="••••"
          disabled={busy}
          aria-label="Clave de firma de 4 dígitos"
        />
        {error && <p className="et-msg et-msg--error" role="alert">{error}</p>}
        <div className="et-row et-row--end">
          <button type="button" className="et-btn et-btn--ghost" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className={`et-btn ${request.danger ? "et-btn--danger" : "et-btn--accent"}`} disabled={busy || pin.length !== 4}>
            {busy ? "Firmando…" : "Firmar"}
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────
export default function EnterpriseTeam({
  context, onContextChange,
}: {
  context:          EnterpriseContextData;
  onContextChange?: () => void;
}) {
  const { theme } = UseTheme();
  const isLight   = theme === "light";

  const [team,      setTeam]      = useState<TeamData | null>(null);
  const [loading,   setLoading]   = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice,    setNotice]    = useState<{ ok: boolean; text: string } | null>(null);
  const [pinRequest, setPinRequest] = useState<PinRequest | null>(null);

  // Crear / cambiar clave
  const [pinPassword, setPinPassword] = useState("");
  const [pinCurrent,  setPinCurrent]  = useState("");
  const [pinNew,      setPinNew]      = useState("");
  const [pinNew2,     setPinNew2]     = useState("");
  const [pinBusy,     setPinBusy]     = useState(false);
  const [showPinChange, setShowPinChange] = useState(false);

  // Nueva cuenta
  const [newName,   setNewName]   = useState("");
  const [newEmail,  setNewEmail]  = useState("");
  const [newSections, setNewSections] = useState<EnterpriseSection[]>([...SECTION_ORDER]);

  // Logo
  const [logoFile,       setLogoFile]       = useState<File | null>(null);
  // Ya está en el archivo provisorio (ref: el diálogo de clave puede reintentar sin re-subir)
  const logoUploadedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Confirmación de eliminar (doble clic)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const notify = (ok: boolean, text: string) => {
    setNotice({ ok, text });
    window.setTimeout(() => setNotice(n => (n?.text === text ? null : n)), 6000);
  };

  const loadTeam = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/api/enterprise/team`, { withCredentials: true, timeout: 10000 });
      setTeam(data as TeamData);
      setLoadError(null);
    } catch (err) {
      setLoadError(errMsg(err, "No se pudo cargar el equipo."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadTeam(); }, [loadTeam]);

  const logoPreview = useMemo(() => (logoFile ? URL.createObjectURL(logoFile) : null), [logoFile]);
  useEffect(() => () => { if (logoPreview) URL.revokeObjectURL(logoPreview); }, [logoPreview]);

  const pinConfigured = !!team?.pinConfigured;
  const members       = team?.members ?? [];
  const maxMembers    = team?.maxMembers ?? 2;
  const seatsFull     = members.length >= maxMembers;
  const pinLocked     = !!team?.pinLockedUntil && new Date(team.pinLockedUntil) > new Date();

  // ── Clave: crear ───────────────────────────────────────────────
  const createPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinBusy) return;
    if (pinNew.length !== 4 || pinNew !== pinNew2) { notify(false, "Las dos claves tienen que ser iguales y de 4 dígitos."); return; }
    if (!pinPassword) { notify(false, "Ingresá la contraseña de tu cuenta."); return; }
    setPinBusy(true);
    try {
      await axios.post(`${API}/api/enterprise/pin`, { pin: pinNew, password: pinPassword }, { withCredentials: true });
      notify(true, "Clave de firma creada. Te la vamos a pedir en cada acción importante.");
      await loadTeam();
      onContextChange?.();
    } catch (err) {
      notify(false, errMsg(err, "No se pudo crear la clave."));
    } finally {
      setPinPassword(""); setPinNew(""); setPinNew2(""); // nada sensible queda en memoria
      setPinBusy(false);
    }
  };

  // ── Clave: cambiar ─────────────────────────────────────────────
  const changePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinBusy) return;
    if (pinCurrent.length !== 4) { notify(false, "Ingresá tu clave actual."); return; }
    if (pinNew.length !== 4 || pinNew !== pinNew2) { notify(false, "Las dos claves nuevas tienen que ser iguales y de 4 dígitos."); return; }
    setPinBusy(true);
    try {
      await axios.post(`${API}/api/enterprise/pin`, { pin: pinNew, currentPin: pinCurrent }, { withCredentials: true });
      notify(true, "Clave de firma actualizada.");
      setShowPinChange(false);
      await loadTeam();
    } catch (err) {
      notify(false, errMsg(err, "No se pudo cambiar la clave."));
      loadTeam();
    } finally {
      setPinCurrent(""); setPinNew(""); setPinNew2("");
      setPinBusy(false);
    }
  };

  // Ejecuta una acción firmada: devuelve el error para el diálogo o null
  const signed = (fn: (pin: string) => Promise<string>) => async (pin: string): Promise<string | null> => {
    try {
      const okText = await fn(pin);
      notify(true, okText);
      await loadTeam();
      return null;
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 429) loadTeam(); // bloqueada: se refresca el estado
      return errMsg(err, "No se pudo completar la acción.");
    }
  };

  // ── Crear cuenta ───────────────────────────────────────────────
  const requestCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const name  = newName.trim();
    const email = newEmail.trim().toLowerCase();
    if (name.length < 2)                          { notify(false, "Escribí el nombre de la persona."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { notify(false, "Escribí un mail válido."); return; }
    setPinRequest({
      title:       "Crear cuenta",
      description: `${name} (${email}) va a ver: ${sectionsText(newSections)}.`,
      run: signed(async (pin) => {
        const { data } = await axios.post(
          `${API}/api/enterprise/team`,
          { pin, name, email, sections: newSections },
          { withCredentials: true }
        );
        setNewName(""); setNewEmail(""); setNewSections([...SECTION_ORDER]);
        return data?.message || "Cuenta creada.";
      }),
    });
  };

  // ── Cambiar permisos ───────────────────────────────────────────
  const requestSections = (m: TeamMember, next: EnterpriseSection[]) => {
    if (!m.uid || next.length === 0 || sortSections(next).join() === sortSections(m.sections).join()) return;
    setPinRequest({
      title:       "Cambiar permisos",
      description: `${m.name} va a ver: ${sectionsText(next)}.`,
      run: signed(async (pin) => {
        await axios.patch(
          `${API}/api/enterprise/team/${encodeURIComponent(m.uid!)}/sections`,
          { pin, sections: next },
          { withCredentials: true }
        );
        return "Permisos actualizados.";
      }),
    });
  };

  // ── Banear / desbanear ─────────────────────────────────────────
  const requestBan = (m: TeamMember) => {
    if (!m.uid) return;
    const ban = m.status === "active";
    setPinRequest({
      title:       ban ? "Banear cuenta" : "Desbanear cuenta",
      description: ban
        ? `${m.name} no va a poder entrar al panel y se cierran sus sesiones abiertas.`
        : `${m.name} va a poder volver a entrar con su contraseña.`,
      danger: ban,
      run: signed(async (pin) => {
        await axios.post(
          `${API}/api/enterprise/team/${encodeURIComponent(m.uid!)}/${ban ? "ban" : "unban"}`,
          { pin },
          { withCredentials: true }
        );
        return ban ? "Cuenta baneada." : "Cuenta reactivada.";
      }),
    });
  };

  // ── Eliminar ───────────────────────────────────────────────────
  const requestDelete = (m: TeamMember) => {
    if (!m.uid) return;
    if (confirmDelete !== m.uid) {
      setConfirmDelete(m.uid);
      window.setTimeout(() => setConfirmDelete(c => (c === m.uid ? null : c)), 4000);
      return;
    }
    setConfirmDelete(null);
    setPinRequest({
      title:       "Eliminar cuenta",
      description: `Se borra la cuenta de ${m.email}. Lo que publicó queda en la empresa. No se puede deshacer.`,
      danger:      true,
      run: signed(async (pin) => {
        await axios.delete(
          `${API}/api/enterprise/team/${encodeURIComponent(m.uid!)}`,
          { data: { pin }, withCredentials: true }
        );
        return "Cuenta eliminada. Se liberó el lugar.";
      }),
    });
  };

  // ── Reenviar el mail de acceso (no pide clave: no cambia nada) ──
  const resendInvite = async (m: TeamMember) => {
    if (!m.uid) return;
    try {
      await axios.post(`${API}/api/enterprise/team/${encodeURIComponent(m.uid)}/resend-invite`, {}, { withCredentials: true });
      notify(true, `Le reenviamos el mail a ${m.email}.`);
    } catch (err) {
      notify(false, errMsg(err, "No se pudo reenviar el mail."));
    }
  };

  // ── Logo ───────────────────────────────────────────────────────
  const onLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) {
      notify(false, "El logo tiene que ser PNG, JPG o WEBP.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      notify(false, "El logo no puede superar los 5 MB.");
      e.target.value = "";
      return;
    }
    setLogoFile(file);
    logoUploadedRef.current = false;
  };

  const clearLogo = () => {
    setLogoFile(null);
    logoUploadedRef.current = false;
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Sube la imagen al archivo provisorio de la empresa (firma generada en el back)
  const uploadPendingLogo = async (file: File) => {
    const { data: sig } = await axios.post(`${API}/api/enterprise/logo/signature`, {}, { withCredentials: true });
    const form = new FormData();
    form.append("file",            file);
    form.append("api_key",         sig.apiKey);
    form.append("timestamp",       String(sig.timestamp));
    form.append("signature",       sig.signature);
    form.append("upload_preset",   sig.upload_preset);
    form.append("public_id",       sig.public_id);
    form.append("overwrite",       sig.overwrite);
    form.append("invalidate",      sig.invalidate);
    form.append("allowed_formats", sig.allowed_formats);
    await axios.post(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, form);
  };

  const requestLogo = () => {
    if (!logoFile) return;
    const file = logoFile;
    setPinRequest({
      title:       "Cambiar el logo",
      description: "El logo nuevo reemplaza al actual en el panel y en todas tus vacantes publicadas.",
      run: signed(async (pin) => {
        // Si la clave falló antes, la imagen ya está subida: no se vuelve a subir
        if (!logoUploadedRef.current) {
          await uploadPendingLogo(file);
          logoUploadedRef.current = true;
        }
        await axios.put(`${API}/api/enterprise/logo`, { pin }, { withCredentials: true });
        clearLogo();
        onContextChange?.();
        return "Logo actualizado.";
      }),
    });
  };

  const closePin = useCallback(() => setPinRequest(null), []);

  // ── Render ─────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className={`et-wrap${isLight ? " light" : ""}`}>
        <p className="et-muted">Cargando equipo…</p>
      </div>
    );
  }

  if (loadError || !team) {
    return (
      <div className={`et-wrap${isLight ? " light" : ""}`}>
        <p className="et-msg et-msg--error">{loadError ?? "No se pudo cargar el equipo."}</p>
        <button type="button" className="et-btn" onClick={() => { setLoading(true); loadTeam(); }}>Reintentar</button>
      </div>
    );
  }

  return (
    <div className={`et-wrap${isLight ? " light" : ""}`}>

      <header className="et-header">
        <span className="et-eyebrow">Cuenta titular</span>
        <h2 className="et-title">Equipo <span className="et-accent">{members.length + 1}/{maxMembers + 1}</span></h2>
        <p className="et-muted">
          Vos y hasta {maxMembers} personas más. Cada una entra con su propio mail y ve solo las secciones que elijas.
        </p>
      </header>

      {notice && (
        <p className={`et-msg ${notice.ok ? "et-msg--ok" : "et-msg--error"}`} role="status">{notice.text}</p>
      )}

      {/* ── 01 Clave de firma ── */}
      <section className="et-card">
        <div className="et-card-head">
          <span className="et-step">01</span>
          <div>
            <h3 className="et-card-title">Clave de firma</h3>
            <p className="et-muted">4 dígitos que te pedimos para crear, banear o eliminar cuentas, cambiar permisos y cambiar el logo.</p>
          </div>
          {pinConfigured && <span className={`et-badge ${pinLocked ? "et-badge--danger" : "et-badge--ok"}`}>{pinLocked ? "BLOQUEADA" : "ACTIVA"}</span>}
        </div>

        {pinLocked && team.pinLockedUntil && (
          <p className="et-msg et-msg--error">
            Bloqueada por intentos fallidos hasta las {new Date(team.pinLockedUntil).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}.
          </p>
        )}

        {!pinConfigured ? (
          <form className="et-form" onSubmit={createPin}>
            <p className="et-hint">Para crearla, confirmá con la contraseña con la que entrás a Hidden Security.</p>
            <div className="et-grid-3">
              <label className="et-field">
                <span>Contraseña de tu cuenta</span>
                <input className="et-input" type="password" autoComplete="current-password" maxLength={128}
                  value={pinPassword} onChange={e => setPinPassword(e.target.value)} disabled={pinBusy} />
              </label>
              <label className="et-field">
                <span>Clave nueva</span>
                <input className="et-input et-input--pin" type="password" inputMode="numeric" autoComplete="off" maxLength={4}
                  value={pinNew} onChange={e => setPinNew(onlyDigits(e.target.value))} placeholder="••••" disabled={pinBusy} />
              </label>
              <label className="et-field">
                <span>Repetí la clave</span>
                <input className="et-input et-input--pin" type="password" inputMode="numeric" autoComplete="off" maxLength={4}
                  value={pinNew2} onChange={e => setPinNew2(onlyDigits(e.target.value))} placeholder="••••" disabled={pinBusy} />
              </label>
            </div>
            <p className="et-hint">Sin 4 números iguales ni secuencias como 1234. Si la olvidás, pedile a Hidden Security que la resetee.</p>
            <div className="et-row et-row--end">
              <button type="submit" className="et-btn et-btn--accent" disabled={pinBusy}>{pinBusy ? "Guardando…" : "Crear clave"}</button>
            </div>
          </form>
        ) : !showPinChange ? (
          <div className="et-row">
            <button type="button" className="et-btn" onClick={() => setShowPinChange(true)}>Cambiar clave</button>
          </div>
        ) : (
          <form className="et-form" onSubmit={changePin}>
            <div className="et-grid-3">
              <label className="et-field">
                <span>Clave actual</span>
                <input className="et-input et-input--pin" type="password" inputMode="numeric" autoComplete="off" maxLength={4}
                  value={pinCurrent} onChange={e => setPinCurrent(onlyDigits(e.target.value))} placeholder="••••" disabled={pinBusy} />
              </label>
              <label className="et-field">
                <span>Clave nueva</span>
                <input className="et-input et-input--pin" type="password" inputMode="numeric" autoComplete="off" maxLength={4}
                  value={pinNew} onChange={e => setPinNew(onlyDigits(e.target.value))} placeholder="••••" disabled={pinBusy} />
              </label>
              <label className="et-field">
                <span>Repetí la clave nueva</span>
                <input className="et-input et-input--pin" type="password" inputMode="numeric" autoComplete="off" maxLength={4}
                  value={pinNew2} onChange={e => setPinNew2(onlyDigits(e.target.value))} placeholder="••••" disabled={pinBusy} />
              </label>
            </div>
            <div className="et-row et-row--end">
              <button type="button" className="et-btn et-btn--ghost" onClick={() => setShowPinChange(false)} disabled={pinBusy}>Cancelar</button>
              <button type="submit" className="et-btn et-btn--accent" disabled={pinBusy}>{pinBusy ? "Guardando…" : "Guardar clave"}</button>
            </div>
          </form>
        )}
      </section>

      {/* ── 02 Logo ── */}
      <section className={`et-card${!pinConfigured ? " et-card--locked" : ""}`}>
        <div className="et-card-head">
          <span className="et-step">02</span>
          <div>
            <h3 className="et-card-title">Logo de la empresa</h3>
            <p className="et-muted">Se ve en el panel y en tus vacantes. PNG, JPG o WEBP de hasta 5 MB.</p>
          </div>
        </div>

        <div className="et-logo-row">
          <div className="et-logo-box">
            {logoPreview
              ? <img src={logoPreview} alt="Logo nuevo" />
              : context.company.logo
                ? <img src={context.company.logo} alt={context.company.name ?? "Logo actual"} />
                : <span className="et-logo-placeholder">{(context.company.name || "?").charAt(0).toUpperCase()}</span>}
          </div>
          <div className="et-logo-actions">
            <span className="et-hint">{logoFile ? `Nuevo: ${logoFile.name}` : context.company.logo ? "Logo actual" : "Todavía no hay logo"}</span>
            <div className="et-row">
              <label className={`et-btn${!pinConfigured ? " is-disabled" : ""}`}>
                <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={onLogoChange} disabled={!pinConfigured} hidden />
                Elegir imagen
              </label>
              {logoFile && (
                <>
                  <button type="button" className="et-btn et-btn--accent" onClick={requestLogo}>Guardar logo</button>
                  <button type="button" className="et-btn et-btn--ghost" onClick={clearLogo}>Descartar</button>
                </>
              )}
            </div>
          </div>
        </div>
        {!pinConfigured && <p className="et-hint">Primero creá tu clave de firma.</p>}
      </section>

      {/* ── 03 Cuentas ── */}
      <section className={`et-card${!pinConfigured ? " et-card--locked" : ""}`}>
        <div className="et-card-head">
          <span className="et-step">03</span>
          <div>
            <h3 className="et-card-title">Cuentas asignadas</h3>
            <p className="et-muted">{members.length} de {maxMembers}. La persona recibe un mail para elegir su contraseña.</p>
          </div>
        </div>

        {members.length === 0 ? (
          <p className="et-muted">Todavía no asignaste cuentas.</p>
        ) : (
          <ul className="et-members">
            {members.map(m => {
              const banned = m.status === "banned";
              const pending = m.status === "pending" || !m.uid;
              return (
                <li key={m.uid ?? m.email} className={`et-member${banned ? " is-banned" : ""}`}>
                  <span className="et-avatar" aria-hidden="true">{m.name.charAt(0).toUpperCase()}</span>
                  <div className="et-member-info">
                    <span className="et-member-name">
                      {m.name}
                      <span className={`et-badge ${banned ? "et-badge--danger" : pending ? "et-badge--warn" : "et-badge--ok"}`}>
                        {banned ? "BANEADA" : pending ? "CREÁNDOSE" : "ACTIVA"}
                      </span>
                    </span>
                    <span className="et-member-email">{m.email}</span>
                  </div>

                  <div className="et-member-sections">
                    <span className="et-visually-hidden">Qué ve {m.name}</span>
                    <SectionChecks
                      idPrefix={`m-${m.uid ?? m.email}`}
                      value={m.sections}
                      onChange={next => requestSections(m, next)}
                      disabled={!pinConfigured || pending || banned}
                    />
                  </div>

                  <div className="et-member-actions">
                    {!banned && !pending && (
                      <button type="button" className="et-btn et-btn--sm et-btn--ghost" onClick={() => resendInvite(m)}>Reenviar mail</button>
                    )}
                    <button type="button" className={`et-btn et-btn--sm${banned ? "" : " et-btn--warn"}`} onClick={() => requestBan(m)} disabled={!pinConfigured || pending}>
                      {banned ? "Desbanear" : "Banear"}
                    </button>
                    <button type="button" className={`et-btn et-btn--sm et-btn--danger${confirmDelete === m.uid ? " is-confirm" : ""}`} onClick={() => requestDelete(m)} disabled={!pinConfigured || pending}>
                      {confirmDelete === m.uid ? "¿Seguro?" : "Eliminar"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {!seatsFull ? (
          <form className="et-form et-form--new" onSubmit={requestCreate}>
            <span className="et-field-title">Nueva cuenta</span>
            <div className="et-grid-2">
              <label className="et-field">
                <span>Nombre</span>
                <input className="et-input" type="text" maxLength={60} value={newName}
                  onChange={e => setNewName(e.target.value)} placeholder="Ej: Laura Gómez" disabled={!pinConfigured} />
              </label>
              <label className="et-field">
                <span>Mail</span>
                <input className="et-input" type="email" maxLength={254} value={newEmail}
                  onChange={e => setNewEmail(e.target.value)} placeholder="laura@empresa.com" disabled={!pinConfigured} />
              </label>
            </div>
            <div className="et-field">
              <span>Qué puede ver</span>
              <SectionChecks idPrefix="new" value={newSections} onChange={setNewSections} disabled={!pinConfigured} />
            </div>
            <p className="et-hint">El mail no puede tener ya una cuenta en Hidden Security.</p>
            <div className="et-row et-row--end">
              <button type="submit" className="et-btn et-btn--accent" disabled={!pinConfigured}>Crear cuenta</button>
            </div>
          </form>
        ) : (
          <p className="et-hint">Usaste los {maxMembers} lugares. Eliminá una cuenta para crear otra.</p>
        )}
      </section>

      {/* ── Registro ── */}
      {team.log.length > 0 && (
        <section className="et-card">
          <div className="et-card-head">
            <span className="et-step">//</span>
            <div><h3 className="et-card-title">Actividad reciente</h3></div>
          </div>
          <ul className="et-log">
            {team.log.map((l, i) => (
              <li key={`${l.at}-${i}`} className={l.result !== "success" ? "is-fail" : ""}>
                <span className="et-log-date">{fmtDateTime(l.at)}</span>
                <span className="et-log-text">
                  {LOG_LABELS[l.action] ?? l.action}
                  {l.targetEmail ? ` · ${l.targetEmail}` : ""}
                  {l.result !== "success" && ` · ${RESULT_LABELS[l.result] ?? "falló"}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {pinRequest && <PinDialog request={pinRequest} onClose={closePin} />}
    </div>
  );
}