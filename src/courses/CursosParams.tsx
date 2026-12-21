import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import "./cursoParam.css";

// Assets
import img1 from "../assets/soc-photo1.jpg";
import { UseTheme } from "../contexts/ThemeContext";
import LiveTypingText from "../ui/LiveTypingText";

const TOPICS = [
    "Fundamentos de Ciberseguridad",
    "Redes y Protocolos",
    "Sistemas Operativos (Windows y Linux)",
    "Análisis de Logs",
    "Malware y Amenazas",
    "MITRE ATT&CK",
    "SIEM",
    "EDR/XDR",
    "Threat Intelligence",
    "Introducción al Pentesting",
    "OSINT",
    "Python para Ciberseguridad",
    "PowerShell",
    "Active Directory",
    "Cloud Security",
    "Seguridad Web",
    "Gestión de Incidentes",
    "Ingeniería Social",
    "Seguridad en Identidades",
    "Inteligencia Artificial aplicada a Ciberseguridad",
];

const PREVIEW_COUNT = 8;
const LOCKED_CODE = "EN DESARROLLO - PROXIMAMENTE";

const CursosParams = () => {
    const { theme } = UseTheme();
    const navigate = useNavigate();
    const [topicsExpanded, setTopicsExpanded] = useState(false);

    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);

    const sectors = [
        { id: "01", title: "MODERN SOC OPERATIONS", sub: "La formación integral para el SOC moderno", desc: "Desarrollá las habilidades técnicas, operativas y analíticas que hoy demandan los Centros de Operaciones de Seguridad. Aprendé a investigar alertas, correlacionar eventos, responder incidentes y trabajar junto a herramientas de automatización e inteligencia artificial en escenarios inspirados en situaciones reales.", img: img1, code: "SEC_OPS_01" },
        // slug → "cybersecurity-fundamentals" (misma clave que en CoursesData)
        { id: "02", title: "CYBERSECURITY FUNDAMENTALS", sub: "Tu primer paso en ciberseguridad", desc: "Entendé cómo funciona la ciberseguridad hoy: amenazas, identidad, cloud y SaaS, inteligencia artificial, defensa, riesgo, normas e incidentes. Nivel inicial, para cualquier perfil: no requiere conocimientos previos.", img: img1, code: "SEC_FUND_01" },
        { id: "03", title: "THREAT HUNTING", sub: "Búsqueda proactiva de amenazas", desc: "Aprendé a detectar amenazas que logran evadir los mecanismos tradicionales de seguridad. Desarrollá hipótesis de hunting, analizá telemetría, correlacioná eventos y descubrí actividad maliciosa antes de que genere un incidente.", img: img1, code: LOCKED_CODE },
        { id: "04", title: "INCIDENT RESPONSE", sub: "Gestión técnica de incidentes", desc: "Conocé el ciclo completo de respuesta ante incidentes de seguridad. Aprendé a contener, investigar, documentar y colaborar en la recuperación de entornos comprometidos siguiendo metodologías utilizadas por equipos de respuesta profesionales.", img: img1, code: LOCKED_CODE },
        { id: "05", title: "THREAT INTELLIGENCE", sub: "Comprender al adversario", desc: "Analizá actores de amenazas, campañas, TTPs e indicadores de compromiso para transformar información en inteligencia accionable. Aprendé a contextualizar riesgos y fortalecer la detección y la toma de decisiones.", img: img1, code: LOCKED_CODE },
        { id: "06", title: "PENTESTING", sub: "Seguridad ofensiva", desc: "Comprendé cómo piensan y trabajan los atacantes mediante pruebas de penetración controladas. Aprendé reconocimiento, identificación de vulnerabilidades, explotación básica y elaboración de recomendaciones para fortalecer la postura de seguridad.", img: img1, code: LOCKED_CODE },
        { id: "07", title: "GRC", sub: "Gobierno, Riesgo y Cumplimiento", desc: "Desarrollá una visión estratégica de la ciberseguridad. Aprendé a gestionar riesgos, implementar controles, comprender marcos normativos y colaborar con las áreas de negocio para fortalecer la seguridad de la organización.", img: img1, code: LOCKED_CODE },
    ];

    // ── Misma lógica de navegación que antes ──
    const getSlug = (title: string) =>
        title.toLowerCase().replace(/ & /g, "-and-").replace(/\s+/g, "-");

    const available = sectors.filter((s) => s.code !== LOCKED_CODE);
    const locked = sectors.filter((s) => s.code === LOCKED_CODE);

    const visibleTopics = topicsExpanded ? TOPICS : TOPICS.slice(0, PREVIEW_COUNT);

    return (
        <main className={`hcp-root ${theme}`}>

            {/* ── HEADER ── */}
            <header className="hcp-header">
                <motion.div
                    className="hcp-header-inner"
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.8 }}
                >
                    <div className="hcp-header-text">
                        <span className="hcp-terminal">// HABILIDADES - 2026</span>
                        <h1 className="hcp-title Montserrat-900">
                            NUESTROS <span>CURSOS</span>
                        </h1>
                        <span className="hcp-terminal hcp-terminal--muted">
                            Aprendé las habilidades que demanda la industria.
                        </span>
                    </div>
                    <img className="hcp-logo" src="/logos/logo-hidden-final.png" alt="hidden-logo" />
                </motion.div>

                <div className="hcp-intro">
                    <LiveTypingText text="Aprendé las habilidades que demanda la industria. Nuestros cursos están diseñados para desarrollar conocimientos técnicos y operativos basados en escenarios reales, preparándote para enfrentar desafíos del mundo laboral y, cuando corresponda, rendir nuestras certificaciones." />
                </div>
            </header>

            {/* ── PROGRAMA DISPONIBLE ── */}
            <section className="hcp-block">
                <div className="hcp-section-label">
                    <span>PROGRAMAS_ACTIVOS</span>
                    <span className="hcp-count">[{available.length}]</span>
                    <div className="hcp-rule" />
                </div>

                {available.map((p) => {
                    const slug = getSlug(p.title);
                    return (
                        <motion.article
                            key={p.id}
                            className="hcp-featured"
                            initial={{ opacity: 0, y: 24 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.7, delay: 0.2, ease: [0.19, 1, 0.22, 1] }}
                        >
                            <div className="hcp-featured-media">
                                <img src={p.img} alt={p.title} />
                                <div className="hcp-featured-scan" />
                                <span className="hcp-featured-id Montserrat-900">{p.id}</span>
                            </div>

                            <div className="hcp-featured-body">
                                <div className="hcp-status hcp-status--live">
                                    <span className="hcp-dot" />
                                    [{p.code}]
                                </div>
                                <h2 className="hcp-featured-title Montserrat-900">{p.title}</h2>
                                <span className="hcp-featured-sub">// {p.sub}</span>
                                <p className="hcp-featured-desc">{p.desc}</p>

                                <button
                                    className="hcp-cta Montserrat-900"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        navigate(`/courses-info/${slug}`);
                                    }}
                                >
                                    ACCEDER_AL_PROGRAMA [+]
                                </button>
                            </div>
                        </motion.article>
                    );
                })}
            </section>

            {/* ── PROGRAMAS EN DESARROLLO ── */}
            <section className="hcp-block">
                <div className="hcp-section-label">
                    <span>EN_DESARROLLO</span>
                    <span className="hcp-count">[{locked.length}]</span>
                    <div className="hcp-rule" />
                </div>

                <div className="hcp-locked-grid">
                    {locked.map((p) => (
                        <article key={p.id} className="hcp-locked">
                            <div className="hcp-locked-top">
                                <span className="hcp-locked-id">{p.id}</span>
                                <span className="hcp-lock" aria-hidden="true">🔒</span>
                            </div>
                            <h3 className="hcp-locked-title Montserrat-900">{p.title}</h3>
                            <span className="hcp-locked-sub">// {p.sub}</span>
                            <p className="hcp-locked-desc">{p.desc}</p>
                            <div className="hcp-status hcp-status--locked">[{p.code}]</div>
                        </article>
                    ))}
                </div>
            </section>

            {/* ── SECCIÓN: Y MUCHO MÁS ── */}
            <section className="hcp-block hcp-more">
                <div className="hcp-section-label">
                    <span>CONTENIDO_ESPECÍFICO</span>
                    <div className="hcp-rule" />
                </div>

                <div className="hcp-more-body">
                    <div className="hcp-more-left">
                        <h2 className="hcp-more-title Montserrat-900">
                            Y mucho <span>más_</span>
                        </h2>
                        <p className="hcp-more-desc">
                            Además de nuestros programas orientados a roles, Hidden Security ofrecerá cursos específicos para desarrollar habilidades técnicas puntuales que complementen tu crecimiento profesional.
                        </p>
                        <p className="hcp-more-desc">
                            Desde fundamentos para quienes recién comienzan hasta contenidos especializados para profundizar conocimientos en distintas áreas de la ciberseguridad.
                        </p>
                    </div>

                    <div className="hcp-more-right">
                        <span className="hcp-terminal">Algunos de los temas que iremos incorporando incluyen:</span>

                        <ul className="hcp-topics">
                            <AnimatePresence initial={false}>
                                {visibleTopics.map((topic, i) => (
                                    <motion.li
                                        key={topic}
                                        className="hcp-topic"
                                        initial={{ opacity: 0, x: -8 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0 }}
                                        transition={{ delay: i >= PREVIEW_COUNT ? (i - PREVIEW_COUNT) * 0.03 : 0, duration: 0.25 }}
                                    >
                                        <span className="hcp-topic-bullet">_</span>
                                        {topic}
                                    </motion.li>
                                ))}
                            </AnimatePresence>
                        </ul>

                        {topicsExpanded && (
                            <motion.p
                                className="hcp-topics-more"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ delay: 0.3 }}
                            >
                                + Y muchos más, que se irán incorporando de acuerdo con las necesidades del mercado.
                            </motion.p>
                        )}

                        <button
                            className="hcp-toggle"
                            onClick={() => setTopicsExpanded(!topicsExpanded)}
                        >
                            {topicsExpanded
                                ? "MOSTRAR MENOS ↑"
                                : `VER TODOS (${TOPICS.length}) ↓`
                            }
                        </button>
                    </div>
                </div>
            </section>

        </main>
    );
};

export default CursosParams;