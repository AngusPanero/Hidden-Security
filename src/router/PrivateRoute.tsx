import { useEffect, useState, type ReactNode } from "react";
import axios from "axios";
import { useNavigate, useParams } from "react-router-dom";
import { UseSession } from "../contexts/SessionContext.js";
import { UseTheme } from "../contexts/ThemeContext";
import Error from "../processMessages/Error.js";
import Loader from "../loader/Loader.js";
import LoginMinimal from "../navbar/navbarMinimal/LoginMinimal";
import RegisterMinimal from "../navbar/navbarMinimal/RegisterMinimal";
import "../user/userDashboard.css";
import "../user/jobBoard.css";

interface PrivateRouteProps {
    children: ReactNode;
    role: "user" | "admin" | "enterprise" | "partner";
    // true → sin sesión no muestra el error que redirige al inicio: se queda en
    // la página y pide iniciar sesión o registrarse (enlaces compartidos)
    askLogin?: boolean;
}

// ─── Vacante pendiente ────────────────────────────────────────────────────────
// Si alguien abre /vacantes/:id sin sesión, se recuerda el ID para llevarlo ahí
// cuando ingrese. Va en localStorage porque el registro pide activar la cuenta
// desde el mail, y eso abre otra pestaña.
// Se guarda solo el ID (nunca una URL) y se valida al leerlo: aunque lo
// modifiquen, no se puede usar para redirigir a otro sitio.
const PENDING_KEY = "hs_pending_vacancy";
const PENDING_TTL = 24 * 60 * 60 * 1000; // 24 horas
const OBJECT_ID   = /^[a-f\d]{24}$/i;

const savePendingVacancy = (id: string) => {
    try { localStorage.setItem(PENDING_KEY, JSON.stringify({ id, at: Date.now() })); } catch { /* storage bloqueado */ }
};

const clearPendingVacancy = () => {
    try { localStorage.removeItem(PENDING_KEY); } catch { /* storage bloqueado */ }
};

const readPendingVacancy = (): string | null => {
    try {
        const { id, at } = JSON.parse(localStorage.getItem(PENDING_KEY) ?? "{}");
        const fresh = typeof at === "number" && Date.now() - at < PENDING_TTL;
        return fresh && typeof id === "string" && OBJECT_ID.test(id) ? id : null;
    } catch {
        return null;
    }
};

const getUserRole = (user: any): "user" | "admin" | "enterprise" | "partner" => {
    if (user?.admin === true) return "admin";
    if (user?.isEnterprise === true) return "enterprise";
    if (user?.partner === true) return "partner";
    return "user";
};

// IMPORTANTE: este guard es solo UX. La seguridad real está en el backend:
// todo endpoint admin/enterprise/partner tiene que validar el rol con el token
// verificado en el servidor (adminMiddleware, etc.). Una respuesta HTTP se puede
// modificar con un proxy (Burp), así que el frontend nunca es una barrera.
const PrivateRoute = ({ children, role, askLogin = false }: PrivateRouteProps) => {
    const { user, loading, setError } = UseSession();
    const { theme } = UseTheme();
    const navigate = useNavigate();
    const { vacancyId } = useParams();

    const [status, setStatus] = useState<string>("loading");
    // Pantalla de "ingresá para ver": queda abierta aunque loading cambie. Si se
    // desmontara mientras se envía el form, se perderían los datos cargados y el
    // aviso de "revisá tu mail" del registro.
    const [gateOpen,  setGateOpen]  = useState(false);
    const [authPanel, setAuthPanel] = useState<"login" | "register" | null>(null);

    useEffect(() => {
        let cancelled = false;
        setStatus("loading");

        if (loading) return;

        if (!user) {
            setStatus("unauth");
            setGateOpen(true);
            return;
        }

        setGateOpen(false);
        setAuthPanel(null);

        const verifyAccess = async () => {
            try {
                // El rol se toma SIEMPRE de lo que devuelve el servidor (/me),
                // nunca del user guardado en el contexto (que viene de /login
                // o /check-auth y pudo haber sido manipulado).
                const response = await axios.get(`${import.meta.env.VITE_API_URL}/me`, {
                    withCredentials: true
                });

                if (cancelled) return;

                const serverUser = response.data?.user;
                if (response.status !== 200 || !serverUser?.uid) {
                    setStatus("unauth");
                    return;
                }

                // Si el uid del servidor no coincide con el del contexto, algo está mal
                if (serverUser.uid !== (user as any)?.uid) {
                    setStatus("unauth");
                    return;
                }

                const serverRole = getUserRole(serverUser);
                if (serverRole !== role) {
                    setStatus(`wrong-role-${serverRole}`);
                    return;
                }

                // Vino por el enlace de una vacante y acaba de ingresar: el login
                // siempre manda a /dashboard, desde acá se lo lleva a la vacante.
                // Se lee window.location porque el login navega después de setUser.
                const path    = window.location.pathname;
                const pending = readPendingVacancy();
                if (pending && role === "user" && path === "/dashboard") {
                    navigate(`/vacantes/${pending}`, { replace: true });
                }
                // Ya se usó, ya está en una vacante o la cuenta no es de alumno
                if (role !== "user" || path === "/dashboard" || path.startsWith("/vacantes/")) {
                    clearPendingVacancy();
                }

                setStatus("ok");
            } catch (error: any) {
                if (cancelled) return;
                if (error.response?.status === 403) {
                    setStatus("banned");
                } else {
                    setStatus("unauth");
                }
            }
        };

        verifyAccess();

        return () => {
            cancelled = true;
        };
        // navigate queda afuera a propósito: cambia con cada URL y volvería a
        // verificar (y a desmontar el dashboard) cada vez que se abre una vacante
    }, [user, loading, role]); // eslint-disable-line react-hooks/exhaustive-deps

    const showGate = askLogin && gateOpen && !user;

    // La espera corta evita guardar la vacante cuando se cierra sesión estando en
    // ella (ahí la pantalla puede aparecer un instante antes de ir al inicio)
    useEffect(() => {
        if (!showGate || !vacancyId || !OBJECT_ID.test(vacancyId)) return;
        const t = setTimeout(() => savePendingVacancy(vacancyId), 300);
        return () => clearTimeout(t);
    }, [showGate, vacancyId]);

    // Se limpia el error al cambiar de panel: el registro muestra la pantalla de
    // error completa si quedó uno del login (ej. contraseña incorrecta)
    const openPanel = (panel: "login" | "register") => {
        setError(null);
        setAuthPanel(panel);
    };

    if (showGate) return (
        <>
            {!(authPanel && loading) && (
                <div className={`dm-container ${theme}`}>
                    <div className="jb-wrap jb-gate">
                        <span className="jb-eyebrow">Bolsa de trabajo</span>
                        <h1 className="jb-gate-title">Ingresá para ver esta vacante</h1>
                        <p className="jb-gate-text">
                            Iniciá sesión o creá tu cuenta y te llevamos directo a la vacante del enlace.
                        </p>
                        <div className="jb-gate-actions">
                            <button type="button" className="jb-btn jb-btn--primary" onClick={() => openPanel("login")}>
                                Iniciar sesión
                            </button>
                            <button type="button" className="jb-btn jb-btn--ghost" onClick={() => openPanel("register")}>
                                Registrarme
                            </button>
                        </div>
                        <p className="jb-gate-note">
                            Si creás una cuenta nueva, activala desde el mail que te enviamos y después iniciá sesión en este mismo navegador.
                        </p>
                    </div>
                </div>
            )}

            {authPanel === "login" && (
                <LoginMinimal
                    openRegister={() => openPanel("register")}
                    closeLogin={() => setAuthPanel(null)}
                />
            )}
            {authPanel === "register" && (
                <RegisterMinimal
                    openLogin={() => openPanel("login")}
                    // El registro llama a openLogin y enseguida a closeRegister:
                    // solo se cierra si sigue abierto el registro
                    closeRegister={() => setAuthPanel((p) => (p === "register" ? null : p))}
                />
            )}
        </>
    );

    if (loading || status === "loading") return <Loader />;
    if (status.startsWith("wrong-role")) return <Error processMessage={"Acceso Restringido: No corresponde a tu tipo de cuenta."} />;
    if (status === "banned") return <Error processMessage={"Usuario Baneado, contactate con DeepDev."} />;
    if (status === "unauth" || !user) return <Error processMessage={"No autorizado, por favor inicia sesión."} />;

    return status === "ok" ? <>{children}</> : null;
};

export default PrivateRoute;