const productos = {
    APPLE: { 
        nombre: "APPLE TV", 
        descripcion: "🍎 Disfruta Apple TV+ por 30 días por solo **$9.000 COP** 📱🎬", 
        precio: "$9.000", 
        duracion: 30, 
        imagen: "./productos/APPLETV.png", 
        palabrasClave: ['apple', 'appletv', 'apple tv', 'tv apple', 'atv', 'apple plus', 'aple', 'aple tv']
    },

    CANVAPRO: { 
        nombre: "CANVA PRO", 
        descripcion: "🎨 Diseña sin límites con 30 días de Canva Pro por **$25.000 COP** ⚡", 
        precio: "$25.000", 
        duracion: 30, 
        imagen: "./productos/CANVAPRO.png", 
        palabrasClave: ['canva', 'canva pro', 'camba', 'camba pro', 'canba', 'diseño', 'diseñar']
    },

    CHATGPT: { 
        nombre: "CHAT GPT PRO", 
        descripcion: "🤖 Accede a GPT-4 con 30 días de ChatGPT Pro por **$12.000 COP** 💬🔥", 
        precio: "$12.000", 
        duracion: 30, 
        imagen: "./productos/CHATGPT.png", 
        palabrasClave: ['chatgpt', 'chat gpt', 'gpt', 'ia', 'inteligencia artificial', 'chat', 'chat pro', 'gpt4', 'gpt 4']
    },

    CLAROVIDEO: { 
        nombre: "CLARO VIDEO", 
        descripcion: "📺 Disfruta miles de películas y series por **$13.000 COP** durante 30 días 🎞", 
        precio: "$13.000", 
        duracion: 30, 
        imagen: "./productos/CLAROVIDEO.png", 
        palabrasClave: ['claro', 'claro video', 'clarovideo', 'claro vidio', 'claro pelicula']
    },

    CRUNCHYROLL: { 
        nombre: "CRUNCHYROLL", 
        descripcion: "🥋 Anime premium sin anuncios por 30 días por solo **$9.000 COP** 🔥", 
        precio: "$9.000", 
        duracion: 30, 
        imagen: "./productos/CRUNCHYROLL.png", 
        palabrasClave: ['crunchyroll', 'anime', 'crunchi', 'crunchy', 'cruchirol', 'crunchy rol']
    },

    DEEZER: { 
        nombre: "DEEZER", 
        descripcion: "🎵 Música ilimitada sin anuncios por 30 días por **$8.000 COP** 🎧", 
        precio: "$8.000", 
        duracion: 30, 
        imagen: "./productos/DEEZER.png", 
        palabrasClave: ['deezer', 'dizer', 'dizer musica', 'musica', 'dezer']
    },

    DGO: { 
        nombre: "DIRECTV GO", 
        descripcion: "📡 TV en vivo + canales premium por 30 días por **$13.000 COP** 🔥", 
        precio: "$13.000", 
        duracion: 30, 
        imagen: "./productos/DGO.png", 
        palabrasClave: ['directv', 'dgo', 'direct tv', 'directv go', 'directgo', 'direnti', 'direnti go']
    },

    DISNEY: { 
        nombre: "DISNEY+", 
        descripcion: "✨ Disney, Marvel y Star Wars. Premium **$17.000** | Estándar **$9.000** (30 días) 🦸‍♂️📺", 
        precio: "$17.000", 
        duracion: 30, 
        imagen: "./productos/DISNEY+.png", 
        palabrasClave: ['disney', 'disney+', 'marvel', 'star wars', 'diney', 'disnei', 'dineiplus']
    },

    DUOLINGO: { 
        nombre: "DUOLINGO PRO", 
        descripcion: "🦉 Aprende idiomas sin límites por 30 días por **$5.000 COP** 📚", 
        precio: "$5.000", 
        duracion: 30, 
        imagen: "./productos/DUOLINGO.png", 
        palabrasClave: ['duolingo', 'duo lingo', 'idiomas', 'aprender idiomas', 'duo pro']
    },

    EMBY: { 
        nombre: "EMBY", 
        descripcion: "🎬 Servidor multimedia premium por **1 año** por solo **$8.000 COP** 📂", 
        precio: "$8.000", 
        duracion: 365, 
        imagen: "./productos/EMBY.png", 
        palabrasClave: ['emby', 'envi', 'nv', 'mbio', 'servidor']
    },

    EXPRESSVPN: { 
        nombre: "EXPRESS VPN", 
        descripcion: "🔒 Navega seguro y sin límites por 30 días por **$10.000 COP** 🌐", 
        precio: "$10.000", 
        duracion: 30, 
        imagen: "./productos/EXPRESSVPN.png", 
        palabrasClave: ['vpn', 'express vpn', 'expres', 'exprez', 'internet seguro', 'vpn express']
    },

    FLUJOTV: { 
        nombre: "FLUJO TV", 
        descripcion: "📺 +3000 canales en vivo por 30 días por **$9.000 COP** 🔥", 
        precio: "$9.000", 
        duracion: 30, 
        imagen: "./productos/FLUJOTV.png", 
        palabrasClave: ['flujo', 'flujo tv', 'flujotv', 'magisk', 'television flujo', 'fllujo']
    },

    HBOMAX: { 
        nombre: "HBO MAX", 
        descripcion: "🟪 Series y estrenos exclusivos por 30 días por **$9.000 COP** 🎬", 
        precio: "$9.000", 
        duracion: 30, 
        imagen: "./productos/HBOMAX.png", 
        palabrasClave: ['hbo', 'hbo max', 'hboimax', 'hbomax', 'hbbo']
    },

    MUBI: { 
        nombre: "MUBI", 
        descripcion: "🎥 Cine de autor por 30 días solo por **$8.000 COP** 🎭", 
        precio: "$8.000", 
        duracion: 30, 
        imagen: "./productos/MUBI.png", 
        palabrasClave: ['mubi', 'cine culto', 'cine autor', 'movi']
    },

    NETFLIX: { 
        nombre: "NETFLIX", 
        descripcion: "🔴 Accede al catálogo global de Netflix por 30 días por **$13.000 COP** 📺🔥", 
        precio: "$13.000", 
        duracion: 30, 
        imagen: "./productos/NETFLIX.png", 
        palabrasClave: ['netflix', 'netflis', 'nefli', 'net', 'nexflis', 'netfli']
    },

    OFFICE365: { 
        nombre: "OFFICE 365", 
        descripcion: "📘 Word, Excel y más por **1 año** por solo **$15.000 COP** 💼", 
        precio: "$15.000", 
        duracion: 365, 
        imagen: "./productos/OFFICE365.png", 
        palabrasClave: ['office', 'microsoft', 'word', 'excel', 'offis', 'ofis', 'ofice']
    },

    ONLYFANS: { 
        nombre: "ONLYFANS (20 USD)", 
        descripcion: "🔥 Recarga internacional de 20 USD por solo **$20.000 COP** 💳", 
        precio: "$20.000", 
        duracion: 0, 
        imagen: "./productos/ONLYFANS.png", 
        palabrasClave: ['onlyfans', 'only', 'onlifans', 'onli', 'only fan']
    },

    PARAMOUNT: { 
        nombre: "PARAMOUNT +", 
        descripcion: "⭐ Películas y series exclusivas por 30 días por **$9.000 COP** 🎬", 
        precio: "$9.000", 
        duracion: 30, 
        imagen: "./productos/PARAMOUNT.png", 
        palabrasClave: ['paramount', 'paramont', 'paramunt', 'paramount+', 'parramont']
    },

    PORNHUB: { 
        nombre: "PORNHUB", 
        descripcion: "🔞 Acceso premium por 30 días por **$6.000 COP**🔥", 
        precio: "$6.000", 
        duracion: 30, 
        imagen: "./productos/PORNHUB.png", 
        palabrasClave: ['pornhub', 'porn', 'hub', 'phub', 'pormhub']
    },

    PRIMEVIDEO: { 
        nombre: "PRIME VIDEO", 
        descripcion: "📦 Series y contenido exclusivo por 30 días por **$9.000 COP** 🎥", 
        precio: "$9.000", 
        duracion: 30, 
        imagen: "./productos/PRIMEVIDEO.png", 
        palabrasClave: ['prime', 'amazon', 'primevideo', 'prine', 'amason']
    },

    SPOTIFY: { 
        nombre: "SPOTIFY X30 DIAS", 
        descripcion: "🎶 Música sin anuncios por 30 días por **$9.000 COP** 🎧", 
        precio: "$9.000", 
        duracion: 30, 
        imagen: "./productos/SPOTIFY.png", 
        palabrasClave: ['spotify', 'spoty', 'spoti', 'spotifi', 'spotyfy', 'spotifai']
    },

    TIDAL: { 
        nombre: "TIDAL", 
        descripcion: "💎 Audio HiFi premium por 30 días por **$8.000 COP** 🎧", 
        precio: "$8.000", 
        duracion: 30, 
        imagen: "./productos/TIDAL.png", 
        palabrasClave: ['tidal', 'tibal', 'tidal musica', 'tial', 'tida']
    },

    UNIVERSAL: { 
        nombre: "UNIVERSAL +", 
        descripcion: "🌎 Películas y series de Universal por 30 días por **$9.000 COP** 🎬", 
        precio: "$9.000", 
        duracion: 30, 
        imagen: "./productos/UNIVERSAL+.png", 
        palabrasClave: ['universal', 'universa', 'univer', 'universal+', 'unibersal']
    },

    VIKI: { 
        nombre: "VIKI", 
        descripcion: "💖 K-dramas y más por 30 días por **$8.000 COP** 🇰🇷", 
        precio: "$8.000", 
        duracion: 30, 
        imagen: "./productos/VIKI.png", 
        palabrasClave: ['viki', 'kdrama', 'viky', 'viki drama', 'asiaticos']
    },

    VIX: { 
        nombre: "VIX+", 
        descripcion: "📺 Contenido en español por 30 días por **$8.000 COP** 🇪🇸", 
        precio: "$8.000", 
        duracion: 30, 
        imagen: "./productos/VIX.png", 
        palabrasClave: ['vix', 'vix+', 'bix', 'vics', 'vix mas']
    },

    YOUTUBEX30: { 
        nombre: "YOUTUBE PREMIUM X30", 
        descripcion: "▶️ YouTube sin anuncios por 30 días por **$11.000 COP** 😎", 
        precio: "$11.000", 
        duracion: 30, 
        imagen: "./productos/YTPREMIUMX1.png", 
        palabrasClave: ['youtube', 'yt', 'premium', '30 dias', 'yotu', 'yotube', 'yutu']
    },

    YOUTUBEX90: { 
        nombre: "YOUTUBE PREMIUM X90", 
        descripcion: "▶️ 3 meses de YouTube Premium por **$20.000 COP** 🔥", 
        precio: "$20.000", 
        duracion: 90, 
        imagen: "./productos/YTPREMIUMX3.png", 
        palabrasClave: ['youtube', 'yt', 'premium', '90 dias', 'tres meses', 'yotube90']
    }
};

const mediosPago = {
    texto: `💳 *MEDIOS DE PAGO*\n\n1️⃣ Bancolombia: 912-683039-91\n   SEBASTIAN VARGAS\n\n2️⃣ Nequi/Daviplata: 3144413062\n\n✅ Envía el comprobante`,
    imagen: "./medios_pago/qr_pago.png"
};

const infoSoporte = `🛠️ *SOPORTE TÉCNICO*\n\nEstamos aquí para:\n• Garantías\n• Problemas técnicos\n• Consultas\n\n⏰ Lun-Vie 8am-10pm`;

module.exports = {
    productos,
    mediosPago,
    infoSoporte
};