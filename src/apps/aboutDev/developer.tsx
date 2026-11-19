import { useId, useState } from "react";
import { AndroidLogoIcon, ArrowSquareOutIcon, CodeIcon, GithubLogoIcon, GlobeIcon, TerminalWindowIcon } from "@phosphor-icons/react";
import PROFILE from "../../assets/dev_icon.jpg";
import STIYA from "../../assets/logo.png";
import { useDesktopTheme } from "../../components/desktop/useDesktopTheme";
import "./developer.css";

const portfolioUrl = "https://developerharsh01.vercel.app/";
const githubUrl = "https://github.com/ryoharsh";
const projectUrl = githubUrl + "/StiyaOS";

const skills = [
    { title: "Android", icon: AndroidLogoIcon, items: "Kotlin, Java, Dart" },
    { title: "Web", icon: GlobeIcon, items: "HTML, CSS, JavaScript, TypeScript" },
    { title: "Programming", icon: TerminalWindowIcon, items: "Python, C, C++, C#" },
];

export default function AboutDev() {
    const theme = useDesktopTheme();
    const sectionId = useId();
    const [view, setView] = useState<"overview" | "portfolio">("overview");

    return (
        <section className="stiya-developer" data-theme={theme} aria-label="Developer">
            <header className="stiya-developer__bar">
                <nav aria-label="Developer views">
                    <button type="button" aria-current={view === "overview" ? "page" : undefined} onClick={() => setView("overview")}>
                        Overview
                    </button>
                    <button type="button" aria-current={view === "portfolio" ? "page" : undefined} onClick={() => setView("portfolio")}>
                        Portfolio
                    </button>
                </nav>
                <a className="stiya-developer__button" href={githubUrl} target="_blank" rel="noopener noreferrer">
                    <GithubLogoIcon size={17} aria-hidden /> GitHub
                </a>
            </header>

            {view === "overview" ? (
                <div className="stiya-developer__scroll">
                    <div className="stiya-developer__content">
                        <section className="stiya-developer__profile" aria-labelledby={sectionId + "-name"}>
                            <img className="stiya-developer__portrait" src={PROFILE} alt="" width={112} height={112} />
                            <div className="stiya-developer__bio">
                                <p className="stiya-developer__handle">@ryoharsh</p>
                                <h1 id={sectionId + "-name"}>Harsh Kumar Singh</h1>
                                <p className="stiya-developer__role">Full-stack and Android developer</p>
                                <p>I build Android apps and web experiences, including StiyaOS, a desktop environment for the browser and Electron.</p>
                            </div>
                        </section>

                        <section className="stiya-developer__work" aria-labelledby={sectionId + "-work"}>
                            <h2 id={sectionId + "-work"}>Featured project</h2>
                            <article className="stiya-developer__project">
                                <span className="stiya-developer__project-icon"><img src={STIYA} alt="" width={26} height={26} /></span>
                                <div>
                                    <h3>StiyaOS</h3>
                                    <p>A desktop workspace with window management, built-in apps, and personalization.</p>
                                </div>
                                <a className="stiya-developer__button" href={projectUrl} target="_blank" rel="noopener noreferrer">
                                    <CodeIcon size={17} aria-hidden /> Source code <ArrowSquareOutIcon size={14} aria-hidden />
                                </a>
                            </article>
                        </section>

                        <section className="stiya-developer__work" aria-labelledby={sectionId + "-skills"}>
                            <h2 id={sectionId + "-skills"}>Skills</h2>
                            <ul className="stiya-developer__skills">
                                {skills.map(({ title, icon: Icon, items }) => (
                                    <li key={title}>
                                        <Icon size={19} aria-hidden />
                                        <div><h3>{title}</h3><p>{items}</p></div>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    </div>
                </div>
            ) : (
                <div className="stiya-developer__portfolio">
                    <div className="stiya-developer__portfolio-bar">
                        <span>developerharsh01.vercel.app</span>
                        <a className="stiya-developer__button" href={portfolioUrl} target="_blank" rel="noopener noreferrer">
                            <ArrowSquareOutIcon size={16} aria-hidden /> Open website
                        </a>
                    </div>
                    <iframe
                        src={portfolioUrl}
                        title="Harsh Kumar Singh’s portfolio"
                        sandbox="allow-scripts allow-same-origin"
                        referrerPolicy="no-referrer"
                    />
                </div>
            )}
        </section>
    );
}
