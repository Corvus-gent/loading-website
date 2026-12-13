"use strict";

const languageKeys = [
  "wiki", "directory", "language", "skip", "bio", "explore", "chapters", "kaoly", "corvus", "mat", "bjj", "search", "empty", "top",
  "work", "sport", "social", "community", "support", "home", "profile", "cv", "socialcv", "now", "hub", "archive", "demo", "results", "readme",
];
const languageText = {
  en: [
    "Personal wiki", "Link index", "Language", "Skip to profile", "I invented Kaoly (.kao), build software at Corvus and train Brazilian jiu-jitsu.", "Explore my links", "Wiki entries", "In Remontada Analysis, I use my programming language to turn football passes into musical notes.", "My software workshop, from small tools to an operating system written in Rust.", "On the mat", "My jiu-jitsu footage, rolls and competition profile.", "Search links", "No links match your search.", "Back to top",
    "Projects & software", "Jiu-jitsu", "Social profiles", "Portfolio & community", "Support", "Corvus home", "My portfolio", "My CV", "Social media CV", "What I’m doing now", "Corvus link hub", "Roll archive", "Corvus Noctis demo", "Competition profile", "Kaoly in eight languages",
  ],
  nl: [
    "Persoonlijke wiki", "Linkindex", "Taal", "Naar mijn profiel", "Ik heb Kaoly (.kao) uitgevonden, bouw software bij Corvus en train Braziliaans jiujitsu.", "Bekijk mijn links", "In de wiki", "In Remontada Analysis zet ik met mijn programmeertaal voetbalpasses om in muzieknoten.", "Mijn werkplaats voor software, van kleine tools tot een besturingssysteem in Rust.", "Op de mat", "Mijn jiujitsubeelden, sparringsessies en wedstrijdprofiel.", "Zoek een link", "Geen links gevonden.", "Terug naar boven",
    "Projecten en software", "Jiujitsu", "Sociale profielen", "Portfolio en community", "Steun", "Corvus-homepage", "Mijn portfolio", "Mijn cv", "Mijn socialemedia-cv", "Waar ik nu mee bezig ben", "Corvus-linkpagina", "Sparringarchief", "Corvus Noctis-demo", "Wedstrijdprofiel", "Kaoly in acht talen",
  ],
  es: [
    "Wiki personal", "Índice de enlaces", "Idioma", "Ir al perfil", "Inventé Kaoly (.kao), desarrollo software en Corvus y practico jiu-jitsu brasileño.", "Ver mis enlaces", "Entradas de la wiki", "En Remontada Analysis uso mi lenguaje de programación para convertir pases de fútbol en notas musicales.", "Mi taller de software abarca desde pequeñas herramientas hasta un sistema operativo escrito en Rust.", "En el tatami", "Mis vídeos de jiu-jitsu, sesiones de combate y perfil de competición.", "Buscar enlaces", "No se han encontrado enlaces.", "Volver arriba",
    "Proyectos y software", "Jiu-jitsu", "Redes sociales", "Portafolio y comunidad", "Apoyo", "Inicio de Corvus", "Mi portafolio", "Mi currículum", "Currículum de redes sociales", "En qué estoy trabajando", "Enlaces de Corvus", "Archivo de combates", "Demo de Corvus Noctis", "Perfil de competición", "Kaoly en ocho idiomas",
  ],
  fr: [
    "Wiki personnel", "Index des liens", "Langue", "Aller au profil", "J’ai inventé Kaoly (.kao), je développe des logiciels chez Corvus et je pratique le jiu-jitsu brésilien.", "Voir mes liens", "Articles du wiki", "Dans Remontada Analysis, j’utilise mon langage de programmation pour transformer des passes de football en notes de musique.", "Mon atelier logiciel, des petits outils au système d’exploitation écrit en Rust.", "Sur le tatami", "Mes vidéos de jiu-jitsu, mes séances de combat et mon profil de compétition.", "Chercher un lien", "Aucun lien ne correspond à la recherche.", "Retour en haut",
    "Projets et logiciels", "Jiu-jitsu", "Réseaux sociaux", "Portfolio et communauté", "Soutien", "Accueil de Corvus", "Mon portfolio", "Mon CV", "CV réseaux sociaux", "Mes projets en cours", "Liens de Corvus", "Archives des combats", "Démo de Corvus Noctis", "Profil de compétition", "Kaoly en huit langues",
  ],
  pt: [
    "Wiki pessoal", "Índice de ligações", "Idioma", "Ir para o perfil", "Inventei a linguagem Kaoly (.kao), desenvolvo software na Corvus e treino jiu-jitsu brasileiro.", "Ver as minhas ligações", "Artigos da wiki", "No Remontada Analysis, uso a minha linguagem de programação para converter passes de futebol em notas musicais.", "A minha oficina de software, desde pequenas ferramentas até um sistema operativo escrito em Rust.", "No tatami", "Os meus vídeos de jiu-jitsu, treinos de combate e perfil de competição.", "Procurar ligações", "Nenhuma ligação corresponde à pesquisa.", "Voltar ao início",
    "Projetos e software", "Jiu-jitsu", "Redes sociais", "Portefólio e comunidade", "Apoio", "Página inicial da Corvus", "O meu portefólio", "O meu currículo", "Currículo de redes sociais", "O que estou a fazer", "Ligações da Corvus", "Arquivo de combates", "Demonstração de Corvus Noctis", "Perfil de competição", "Kaoly em oito línguas",
  ],
  de: [
    "Persönliches Wiki", "Linkverzeichnis", "Sprache", "Zum Profil", "Ich habe Kaoly (.kao) erfunden, entwickle Software bei Corvus und trainiere brasilianisches Jiu-Jitsu.", "Meine Links entdecken", "Wiki-Einträge", "In Remontada Analysis verwandle ich mit meiner Programmiersprache Fußballpässe in Musiknoten.", "Meine Softwarewerkstatt, von kleinen Werkzeugen bis zu einem in Rust geschriebenen Betriebssystem.", "Auf der Matte", "Meine Jiu-Jitsu-Videos, Sparrings und mein Wettkampfprofil.", "Links suchen", "Keine passenden Links gefunden.", "Nach oben",
    "Projekte und Software", "Jiu-Jitsu", "Soziale Profile", "Portfolio und Community", "Unterstützen", "Corvus-Startseite", "Mein Portfolio", "Mein Lebenslauf", "Social-Media-Lebenslauf", "Woran ich gerade arbeite", "Corvus-Linkübersicht", "Sparring-Archiv", "Corvus-Noctis-Demo", "Wettkampfprofil", "Kaoly in acht Sprachen",
  ],
  zh: [
    "个人维基", "链接索引", "语言", "跳至个人简介", "我发明了 Kaoly（.kao），在 Corvus 开发软件，平时也练巴西柔术。", "浏览我的链接", "维基条目", "在 Remontada Analysis 项目中，我用自己设计的编程语言把足球传球记录转成音符。", "我的软件工作室。作品既有小工具，也有用 Rust 编写的操作系统。", "走上训练垫", "我的柔术训练视频、实战记录和参赛资料。", "搜索链接", "没有找到匹配的链接。", "返回顶部",
    "项目与软件", "巴西柔术", "社交账号", "作品集与社区", "支持我", "Corvus 首页", "我的作品集", "我的简历", "社交媒体简历", "我的近况", "Corvus 链接集", "柔术实战视频", "Corvus Noctis 演示", "参赛资料", "Kaoly 八种语言介绍",
  ],
  ca: [
    "Viqui personal", "Índex d’enllaços", "Llengua", "Ves al perfil", "He inventat Kaoly (.kao), desenvolupo programari a Corvus i practico jiu-jitsu brasiler.", "Explora els meus enllaços", "Entrades del viqui", "A Remontada Analysis faig servir el meu llenguatge de programació per convertir passades de futbol en notes musicals.", "El meu taller de programari, amb petites eines i un sistema operatiu escrit en Rust.", "Al tatami", "Els meus vídeos de jiu-jitsu, les sessions de combat i el perfil de competició.", "Cerca enllaços", "No s’ha trobat cap enllaç.", "Torna a dalt",
    "Projectes i programari", "Jiu-jitsu", "Xarxes socials", "Portafolis i comunitat", "Suport", "Inici de Corvus", "El meu portafolis", "El meu currículum", "Currículum de xarxes socials", "En què treballo ara", "Enllaços de Corvus", "Arxiu de combats", "Demostració de Corvus Noctis", "Perfil de competició", "Kaoly en vuit llengües",
  ],
};
const locales = Object.fromEntries(Object.entries(languageText).map(([code, values]) => [code, Object.fromEntries(languageKeys.map((key, index) => [key, values[index]]))]));
