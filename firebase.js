// Configuração pública do Firebase para aplicações web.
// Não coloque aqui chaves privadas, tokens de serviço ou chave secreta de IA.
(() => {
  const firebaseConfig = {
    apiKey: "AIzaSyD-REPLACE_WITH_YOUR_CURRENT_WEB_API_KEY",
    authDomain: "facility-ai-56.firebaseapp.com",
    projectId: "facility-ai-56",
    storageBucket: "facility-ai-56.firebasestorage.app",
    messagingSenderId: "717816896710",
    appId: "1:717816896710:web:0f6cdad966e8d026090bc7"
  };

  try {
    if (!window.firebase) throw new Error("SDK do Firebase não foi carregado.");
    if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
    window.facilityFirebase = {
      auth: firebase.auth(),
      db: firebase.firestore(),
      ready: true
    };
  } catch (error) {
    console.error("Falha ao iniciar Firebase:", error);
    window.facilityFirebase = { auth: null, db: null, ready: false, error };
  }
})();