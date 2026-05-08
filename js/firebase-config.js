const firebaseConfig = {
  apiKey: "AIzaSyBY0nqRGsqMMDFTENPoT3es5NQZpUTGRe0",
  authDomain: "energy-meter-data-37caf.firebaseapp.com",
  databaseURL: "https://energy-meter-data-37caf-default-rtdb.firebaseio.com",
  projectId: "energy-meter-data-37caf",
  storageBucket: "energy-meter-data-37caf.firebasestorage.app",
  messagingSenderId: "525817374062",
  appId: "1:525817374062:web:c815bdd169e60c1c98cd7f"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();
