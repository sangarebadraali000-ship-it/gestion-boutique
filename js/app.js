

/* =========================================
   CONNEXION A FIREBASE
========================================= */

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDoc,
  setDoc
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";


const firebaseConfig = {
  apiKey: "AIzaSyDn5AeT0A706tZskoDvv6lZlZeLl0ukzSU",
  authDomain: "gestion-boutique-7104c.firebaseapp.com",
  projectId: "gestion-boutique-7104c",
  storageBucket: "gestion-boutique-7104c.firebasestorage.app",
  messagingSenderId: "950954954656",
  appId: "1:950954954656:web:1cb00bfef4f42f294d5ec5"
};

const applicationFirebase = initializeApp(firebaseConfig);
const auth = getAuth(applicationFirebase);
const db = getFirestore(applicationFirebase);

auth.languageCode = "fr";

let utilisateurConnecte = null;
let synchronisationActive = false;


/* =========================================
   0. OUTILS GENERAUX
========================================= */

function lireStockage(cle, valeurParDefaut) {
  const texte = localStorage.getItem(cle);

  if (texte === null) return valeurParDefaut;

  try {
    const valeur = JSON.parse(texte);
    return valeur === null ? valeurParDefaut : valeur;
  } catch (erreur) {
    localStorage.setItem(cle + "_corrompu", texte);
    console.warn("Données illisibles pour : " + cle);
    return valeurParDefaut;
  }
}

function formaterFCFA(montant) {
  return Number(montant || 0).toLocaleString("fr-FR") + " FCFA";
}

function enregistrer(cle, donnees) {
  localStorage.setItem(cle, JSON.stringify(donnees));
}

function echapperHTML(texte) {
  return String(texte ?? "").replace(/[&<>"']/g, function(caractere) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[caractere];
  });
}


/* =========================================
   1. DONNEES DE L'APPLICATION
========================================= */

let depenses = lireStockage("depenses", []);
let dettes = lireStockage("dettes", []);
let ventes = lireStockage("ventes", []);
let categories = lireStockage("categories", []);
let produits = lireStockage("produits", []);

let commerce = lireStockage("commerce", {
  nom: "",
  type: "",
  logo: ""
});

// Sécurisation des anciennes données
if (!Array.isArray(depenses)) depenses = [];
if (!Array.isArray(dettes)) dettes = [];
if (!Array.isArray(ventes)) ventes = [];
if (!Array.isArray(categories)) categories = [];
if (!Array.isArray(produits)) produits = [];

if (!commerce || typeof commerce !== "object" || Array.isArray(commerce)) {
  commerce = { nom: "", type: "", logo: "" };
}


/* =========================================
   2. NAVIGATION ENTRE LES PAGES
========================================= */

const boutonsNavigation = document.querySelectorAll(".nav-btn");
const pages = document.querySelectorAll(".page");

function ouvrirPage(nomPage) {
  const pageDemandee = document.getElementById("page-" + nomPage);

  if (!pageDemandee) {
    console.warn("Page introuvable : " + nomPage);
    return;
  }

  pages.forEach(function(page) {
    page.classList.remove("active");
  });

  boutonsNavigation.forEach(function(bouton) {
    bouton.classList.remove("actif");
  });

  pageDemandee.classList.add("active");

  const boutonActif = document.querySelector(
    '.nav-btn[data-page="' + nomPage + '"]'
  );

  if (boutonActif) {
    boutonActif.classList.add("actif");
  }

  // Actualiser les informations à chaque ouverture
  if (nomPage === "ventes") {
    chargerProduitsVente();
    afficherVentes();
  }

  if (nomPage === "historique") {
    afficherHistorique();
  }

  if (nomPage === "bilan") {
    afficherBilan();
  }
}

boutonsNavigation.forEach(function(bouton) {
  bouton.addEventListener("click", function() {
    ouvrirPage(bouton.dataset.page);
  });
});


/* =========================================
   3. ELEMENTS HTML
========================================= */

// Dépenses
const formDepense = document.getElementById("form-depense");
const listeDepenses = document.getElementById("liste-depenses");
const totalDepenses = document.getElementById("total-depenses");

// Dettes
const formDette = document.getElementById("form-dette");
const listeDettes = document.getElementById("liste-dettes");
const totalDettes = document.getElementById("total-dettes");

// Produits
const formProduit = document.getElementById("form-produit");
const listeProduits = document.getElementById("liste-produits");
const categorieProduit = document.getElementById("categorie-produit");

// Catégories
const formCategorie = document.getElementById("form-categorie");
const nomCategorie = document.getElementById("nom-categorie");
const listeCategories = document.getElementById("liste-categories");

// Ventes
const formVente = document.getElementById("form-vente");
const produitVente = document.getElementById("produit-vente");
const quantiteVente = document.getElementById("quantite-vente");
const prixVenteUnitaire = document.getElementById("prix-vente-unitaire");
const modePaiement = document.getElementById("mode-paiement");
const montantTotalVente = document.getElementById("montant-total-vente");
const listeVentes = document.getElementById("liste-ventes");


/* =========================================
   4. SAUVEGARDE DES DONNEES
========================================= */


function sauvegarderDepenses() {
  enregistrer("depenses", depenses);
  sauvegarderDansCloud("depenses", depenses);
}

function sauvegarderDettes() {
  enregistrer("dettes", dettes);
  sauvegarderDansCloud("dettes", dettes);
}

function sauvegarderProduits() {
  enregistrer("produits", produits);
  sauvegarderDansCloud("produits", produits);
}

function sauvegarderCategories() {
  enregistrer("categories", categories);
  sauvegarderDansCloud("categories", categories);
}

function sauvegarderVentes() {
  enregistrer("ventes", ventes);
  sauvegarderDansCloud("ventes", ventes);
}


/* =========================================
   5. TABLEAU DE BORD
========================================= */

function mettreAJourAccueil() {
  const aujourdhui = new Date().toLocaleDateString("fr-FR");

  let totalJour = 0;
  let totalDepense = 0;
  let totalDette = 0;

  ventes.forEach(function(vente) {
    if (new Date(vente.date).toLocaleDateString("fr-FR") === aujourdhui) {
      totalJour += Number(vente.total) || 0;
    }
  });

  depenses.forEach(function(depense) {
    totalDepense += Number(depense.montant) || 0;
  });

  dettes.forEach(function(dette) {
    totalDette += Math.max(
      0,
      (Number(dette.montant) || 0) - (Number(dette.paye) || 0)
    );
  });

  document.getElementById("ventes-jour").textContent =
    formaterFCFA(totalJour);

  totalDepenses.textContent = formaterFCFA(totalDepense);
  totalDettes.textContent = formaterFCFA(totalDette);

  document.getElementById("nombre-produits").textContent = produits.length;
}


/* =========================================
   6. GESTION DES DEPENSES
========================================= */

function afficherDepenses() {
  listeDepenses.innerHTML = "";

  let total = 0;

  depenses.forEach(function(depense) {
    total += Number(depense.montant) || 0;

    const li = document.createElement("li");
    const texte = document.createElement("span");

    texte.textContent =
      depense.libelle + " (" + depense.categorie + ") : " +
      formaterFCFA(depense.montant);

    const bouton = document.createElement("button");
    bouton.textContent = "Supprimer";
    bouton.className = "supprimer";

    bouton.addEventListener("click", function() {
      supprimerDepense(depense.id);
    });

    li.append(texte, bouton);
    listeDepenses.appendChild(li);
  });

  totalDepenses.textContent = formaterFCFA(total);
  mettreAJourAccueil();
}

formDepense.addEventListener("submit", function(event) {
  event.preventDefault();

  const montant = Number(document.getElementById("montant").value);

  if (!Number.isFinite(montant) || montant <= 0) {
    alert("Entre un montant valide.");
    return;
  }

  depenses.push({
    id: Date.now(),
    libelle: document.getElementById("libelle").value.trim(),
    montant: montant,
    categorie: document.getElementById("categorie").value
  });

  sauvegarderDepenses();
  afficherDepenses();
  afficherBilan();
  formDepense.reset();
});

function supprimerDepense(id) {
  depenses = depenses.filter(function(depense) {
    return depense.id !== id;
  });

  sauvegarderDepenses();
  afficherDepenses();
  afficherBilan();
}


/* =========================================
   7. GESTION DES DETTES
========================================= */

function afficherDettes() {
  listeDettes.innerHTML = "";

  let total = 0;

  dettes.forEach(function(dette) {
    const montant = Number(dette.montant) || 0;
    const paye = Number(dette.paye) || 0;
    const reste = Math.max(0, montant - paye);

    total += reste;

    const li = document.createElement("li");
    const texte = document.createElement("span");

    texte.textContent =
      dette.client +
      (dette.note ? " (" + dette.note + ")" : "") +
      " : doit " + formaterFCFA(montant) +
      ", payé " + formaterFCFA(paye) +
      ", reste " + formaterFCFA(reste);

    const bouton = document.createElement("button");

    if (reste > 0) {
      bouton.textContent = "Payer";

      bouton.addEventListener("click", function() {
        payerDette(dette.id);
      });
    } else {
      bouton.textContent = "Soldée, retirer";
      bouton.className = "supprimer";

      bouton.addEventListener("click", function() {
        supprimerDette(dette.id);
      });
    }

    li.append(texte, bouton);
    listeDettes.appendChild(li);
  });

  totalDettes.textContent = formaterFCFA(total);
  mettreAJourAccueil();
}

formDette.addEventListener("submit", function(event) {
  event.preventDefault();

  const montant = Number(document.getElementById("montant-dette").value);

  if (!Number.isFinite(montant) || montant <= 0) {
    alert("Entre un montant valide.");
    return;
  }

  dettes.push({
    id: Date.now(),
    client: document.getElementById("client").value.trim(),
    montant: montant,
    paye: 0
  });

  sauvegarderDettes();
  afficherDettes();
  afficherBilan();
  formDette.reset();
});

function payerDette(id) {
  const dette = dettes.find(function(d) {
    return d.id === id;
  });

  if (!dette) return;

  const reste = Number(dette.montant) - Number(dette.paye || 0);

  const saisie = prompt(
    "Montant payé (reste : " + formaterFCFA(reste) + ")"
  );

  if (saisie === null) return;

  const versement = Number(saisie);

  if (!Number.isFinite(versement) || versement <= 0 || versement > reste) {
    alert("Entre un montant valide, inférieur ou égal au reste.");
    return;
  }

  dette.paye = (Number(dette.paye) || 0) + versement;

  sauvegarderDettes();
  afficherDettes();
  afficherBilan();
}

function supprimerDette(id) {
  dettes = dettes.filter(function(dette) {
    return dette.id !== id;
  });

  sauvegarderDettes();
  afficherDettes();
  afficherBilan();
}


/* =========================================
   8. GESTION DES CATEGORIES
========================================= */

function afficherCategories() {
  listeCategories.innerHTML = "";

  categorieProduit.innerHTML =
    '<option value="">Choisir une catégorie</option>';

  categories.forEach(function(categorie) {
    const li = document.createElement("li");
    li.textContent = categorie;
    listeCategories.appendChild(li);

    const option = document.createElement("option");
    option.value = categorie;
    option.textContent = categorie;
    categorieProduit.appendChild(option);
  });
}

formCategorie.addEventListener("submit", function(event) {
  event.preventDefault();

  const nouvelleCategorie = nomCategorie.value.trim();

  if (!nouvelleCategorie) return;

  const existe = categories.some(function(categorie) {
    return categorie.toLowerCase() === nouvelleCategorie.toLowerCase();
  });

  if (existe) {
    alert("Cette catégorie existe déjà.");
    return;
  }

  categories.push(nouvelleCategorie);

  sauvegarderCategories();
  afficherCategories();
  formCategorie.reset();
});


/* =========================================
   9. GESTION DES PRODUITS
========================================= */

function afficherProduits() {
  listeProduits.innerHTML = "";

  produits.forEach(function(produit) {
    const li = document.createElement("li");
    const texte = document.createElement("span");

    const seuil = Number(produit.seuil ?? 5);

    const etatStock = Number(produit.quantite) <= seuil
      ? " ⚠️ STOCK FAIBLE"
      : " ✅ Stock disponible";

    texte.textContent =
      produit.nom +
      " | Catégorie : " + produit.categorie +
      " | Achat : " + formaterFCFA(produit.prixAchat) +
      " | Vente : " + formaterFCFA(produit.prixVente) +
      " | Stock : " + produit.quantite + " " + produit.unite +
      " | Seuil : " + seuil +
      " | " + etatStock;

    const boutonAppro = document.createElement("button");
    boutonAppro.textContent = "Approvisionner";
    boutonAppro.addEventListener("click", function() {
      approvisionnerProduit(produit.id);
    });

    const boutonModifier = document.createElement("button");
    boutonModifier.textContent = "Modifier";
    boutonModifier.addEventListener("click", function() {
      modifierProduit(produit.id);
    });

    const boutonSupprimer = document.createElement("button");
    boutonSupprimer.textContent = "Supprimer";
    boutonSupprimer.className = "supprimer";
    boutonSupprimer.addEventListener("click", function() {
      supprimerProduit(produit.id);
    });

    li.append(texte, boutonAppro, boutonModifier, boutonSupprimer);
    listeProduits.appendChild(li);
  });

  chargerProduitsVente();
  mettreAJourAccueil();
}

formProduit.addEventListener("submit", function(event) {
  event.preventDefault();

  if (categories.length === 0) {
    alert("Ajoute d'abord une catégorie.");
    return;
  }

  const quantite = Number(document.getElementById("quantite-stock").value);
  const seuil = Number(document.getElementById("seuil-stock").value);
  const achat = Number(document.getElementById("prix-achat").value);
  const vente = Number(document.getElementById("prix-vente").value);

  if (
    !Number.isInteger(quantite) || quantite < 0 ||
    !Number.isInteger(seuil) || seuil < 0 ||
    !Number.isFinite(achat) || achat < 0 ||
    !Number.isFinite(vente) || vente <= 0
  ) {
    alert("Vérifie les prix, la quantité et le seuil.");
    return;
  }

  produits.push({
    id: Date.now(),
    nom: document.getElementById("nom-produit").value.trim(),
    categorie: categorieProduit.value,
    prixAchat: achat,
    prixVente: vente,
    quantite: quantite,
    unite: document.getElementById("unite-produit").value.trim(),
    seuil: seuil
  });

  sauvegarderProduits();
  afficherProduits();
  formProduit.reset();

  document.getElementById("seuil-stock").value = 5;
});

function approvisionnerProduit(id) {
  const produit = produits.find(function(p) {
    return p.id === id;
  });

  if (!produit) return;

  const saisie = prompt(
    "Combien de nouvelles unités de " + produit.nom + " avez-vous reçues ?"
  );

  if (saisie === null) return;

  const quantiteAjoutee = Number(saisie);

  if (!Number.isInteger(quantiteAjoutee) || quantiteAjoutee <= 0) {
    alert("Entre une quantité entière supérieure à zéro.");
    return;
  }

  produit.quantite = Number(produit.quantite) + quantiteAjoutee;

  sauvegarderProduits();
  afficherProduits();

  alert("Approvisionnement enregistré avec succès !");
}

function supprimerProduit(id) {
  if (!confirm("Veux-tu vraiment supprimer ce produit ?")) return;

  produits = produits.filter(function(produit) {
    return produit.id !== id;
  });

  sauvegarderProduits();
  afficherProduits();
}

function modifierProduit(id) {
  const produit = produits.find(function(p) {
    return p.id === id;
  });

  if (!produit) return;

  const nouveauNom = prompt("Nom du produit :", produit.nom);
  if (nouveauNom === null || nouveauNom.trim() === "") return;

  const nouvelleCategorie = prompt("Catégorie :", produit.categorie);
  if (nouvelleCategorie === null || nouvelleCategorie.trim() === "") return;

  const nouveauPrixAchat = prompt("Prix d'achat :", produit.prixAchat);
  if (nouveauPrixAchat === null || nouveauPrixAchat.trim() === "") return;

  const nouveauPrixVente = prompt("Prix de vente :", produit.prixVente);
  if (nouveauPrixVente === null || nouveauPrixVente.trim() === "") return;

  const nouvelleQuantite = prompt("Quantité en stock :", produit.quantite);
  if (nouvelleQuantite === null || nouvelleQuantite.trim() === "") return;

  const nouvelleUnite = prompt("Unité :", produit.unite);
  if (nouvelleUnite === null || nouvelleUnite.trim() === "") return;

  const nouveauSeuil = prompt("Seuil d'alerte :", produit.seuil ?? 5);
  if (nouveauSeuil === null || nouveauSeuil.trim() === "") return;

  const achat = Number(nouveauPrixAchat);
  const vente = Number(nouveauPrixVente);
  const quantite = Number(nouvelleQuantite);
  const seuil = Number(nouveauSeuil);

  if (
    !Number.isFinite(achat) || achat < 0 ||
    !Number.isFinite(vente) || vente <= 0 ||
    !Number.isInteger(quantite) || quantite < 0 ||
    !Number.isInteger(seuil) || seuil < 0
  ) {
    alert("Les valeurs saisies ne sont pas valides.");
    return;
  }

  produit.nom = nouveauNom.trim();
  produit.categorie = nouvelleCategorie.trim();
  produit.prixAchat = achat;
  produit.prixVente = vente;
  produit.quantite = quantite;
  produit.unite = nouvelleUnite.trim();
  produit.seuil = seuil;

  sauvegarderProduits();
  afficherProduits();

  alert("Produit modifié avec succès !");
}


/* =========================================
   10. FORMULAIRE DE VENTE
========================================= */

function chargerProduitsVente() {
  produitVente.innerHTML =
    '<option value="">Choisir un produit</option>';

  produits.forEach(function(produit) {
    const option = document.createElement("option");

    option.value = produit.id;
    option.textContent =
      produit.nom + " - " + formaterFCFA(produit.prixVente) +
      " (Stock : " + produit.quantite + ")";

    produitVente.appendChild(option);
  });
}

produitVente.addEventListener("change", function() {
  const id = Number(produitVente.value);

  const produit = produits.find(function(p) {
    return Number(p.id) === id;
  });

  prixVenteUnitaire.value = produit ? produit.prixVente : "";

  calculerMontantVente();
});

function calculerMontantVente() {
  const quantite = Number(quantiteVente.value);
  const prix = Number(prixVenteUnitaire.value);

  montantTotalVente.textContent =
    formaterFCFA(quantite * prix);
}

quantiteVente.addEventListener("input", calculerMontantVente);
prixVenteUnitaire.addEventListener("input", calculerMontantVente);


/* =========================================
   11. ENREGISTREMENT DES VENTES
========================================= */

function enregistrerVente(event) {
  event.preventDefault();

  const idProduit = Number(produitVente.value);

  const produit = produits.find(function(p) {
    return Number(p.id) === idProduit;
  });

  if (!produit) {
    alert("Choisis d'abord un produit.");
    return;
  }

  const quantite = Number(quantiteVente.value);
  const prix = Number(prixVenteUnitaire.value);
  const mode = modePaiement.value;

  if (!Number.isInteger(quantite) || quantite <= 0) {
    alert("Entre une quantité entière supérieure à zéro.");
    return;
  }

  if (!Number.isFinite(prix) || prix < 0) {
    alert("Le prix de vente n'est pas valide.");
    return;
  }

  if (!mode) {
    alert("Choisis un mode de paiement.");
    return;
  }

  if (quantite > Number(produit.quantite)) {
    alert(
      "Stock insuffisant : il reste seulement " +
      produit.quantite + " " + produit.unite + "."
    );
    return;
  }

  let nomClient = "";

  if (mode === "Crédit") {
    const saisie = prompt("Nom du client qui prend à crédit :");

    if (saisie === null || saisie.trim() === "") {
      alert("Le nom du client est obligatoire pour une vente à crédit.");
      return;
    }

    nomClient = saisie.trim();
  }

  const total = quantite * prix;

  // Diminution du stock
  produit.quantite = Number(produit.quantite) - quantite;

  // Enregistrement de la vente
  ventes.push({
    id: Date.now(),
    date: new Date().toISOString(),
    produitId: produit.id,
    produit: produit.nom,
    quantite: quantite,
    prixUnitaire: prix,
    prixAchat: Number(produit.prixAchat) || 0,
    total: total,
    mode: mode,
    client: nomClient
  });

  // Création automatique de la dette
  if (mode === "Crédit") {
    dettes.push({
      id: Date.now() + 1,
      client: nomClient,
      montant: total,
      paye: 0,
      note: produit.nom + " × " + quantite
    });

    sauvegarderDettes();
    afficherDettes();
  }

  sauvegarderProduits();
  sauvegarderVentes();

  afficherProduits();
  afficherVentes();
  afficherHistorique();
  afficherBilan();

  formVente.reset();
  montantTotalVente.textContent = formaterFCFA(0);

  alert("Vente enregistrée : " + formaterFCFA(total));
}

formVente.addEventListener("submit", enregistrerVente);


/* =========================================
   12. AFFICHAGE DES VENTES
========================================= */

function afficherVentes() {
  listeVentes.innerHTML = "";

  ventes.slice().reverse().forEach(function(vente) {
    const li = document.createElement("li");
    const texte = document.createElement("span");

    let ligne =
      new Date(vente.date).toLocaleString("fr-FR") +
      " | " + vente.produit +
      " × " + vente.quantite +
      " = " + formaterFCFA(vente.total) +
      " | " + vente.mode;

    if (vente.client) {
      ligne += " (" + vente.client + ")";
    }

    texte.textContent = ligne;
    li.appendChild(texte);
    listeVentes.appendChild(li);
  });

  mettreAJourAccueil();
}


/* =========================================
   13. HISTORIQUE ET RECUS
========================================= */

function afficherHistorique() {
  const listeHistorique = document.getElementById("liste-historique");
  const nombreVentes = document.getElementById("nombre-ventes-historique");

  listeHistorique.innerHTML = "";

  nombreVentes.textContent =
    "Nombre de ventes : " + ventes.length;

  ventes.slice().reverse().forEach(function(vente) {
    const li = document.createElement("li");
    const contenu = document.createElement("div");

    contenu.textContent =
      new Date(vente.date).toLocaleString("fr-FR") +
      " | " + vente.produit +
      " | Quantité : " + vente.quantite +
      " | Total : " + formaterFCFA(vente.total) +
      " | Paiement : " + vente.mode +
      (vente.client ? " | Client : " + vente.client : "");

    const bouton = document.createElement("button");
    bouton.textContent = "Imprimer le reçu";

    bouton.addEventListener("click", function() {
      imprimerRecu(vente.id);
    });

    li.append(contenu, bouton);
    listeHistorique.appendChild(li);
  });
}

function imprimerRecu(id) {
  const vente = ventes.find(function(v) {
    return Number(v.id) === Number(id);
  });

  if (!vente) {
    alert("Vente introuvable.");
    return;
  }

  const fenetre = window.open("", "_blank", "width=600,height=700");

  if (!fenetre) {
    alert("Autorise les fenêtres pop-up pour imprimer le reçu.");
    return;
  }

  const nomCommerce = echapperHTML(commerce.nom || "Gestion Boutique");
  const date = echapperHTML(new Date(vente.date).toLocaleString("fr-FR"));

  const contenu = `
    <!DOCTYPE html>
    <html lang="fr">
    <head>
      <meta charset="UTF-8">
      <title>Reçu de vente</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          padding: 30px;
          color: #172554;
        }
        .recu {
          max-width: 400px;
          margin: auto;
          border: 1px solid #ddd;
          padding: 25px;
        }
        h2, .centre {
          text-align: center;
        }
        hr {
          border: 0;
          border-top: 1px dashed #aaa;
          margin: 20px 0;
        }
        .total {
          font-size: 20px;
          font-weight: bold;
        }
        @media print {
          body { padding: 0; }
          .recu { border: none; }
        }
      </style>
    </head>
    <body>
      <div class="recu">
        <h2>${nomCommerce}</h2>
        <p class="centre">REÇU DE VENTE</p>
        <hr>
        <p>Date : ${date}</p>
        <p>Produit : ${echapperHTML(vente.produit)}</p>
        <p>Quantité : ${echapperHTML(vente.quantite)}</p>
        <p>Prix unitaire : ${formaterFCFA(vente.prixUnitaire)}</p>
        <p>Mode de paiement : ${echapperHTML(vente.mode)}</p>
        ${vente.client ? `<p>Client : ${echapperHTML(vente.client)}</p>` : ""}
        <hr>
        <p class="total">TOTAL : ${formaterFCFA(vente.total)}</p>
        <hr>
        <p class="centre">Merci pour votre confiance !</p>
      </div>
      <script>
        window.onload = function() {
          window.print();
        };
      <\/script>
    </body>
    </html>
  `;

  fenetre.document.open();
  fenetre.document.write(contenu);
  fenetre.document.close();
}


/* =========================================
   14. BILAN FINANCIER
========================================= */

function afficherBilan() {
  let totalVentes = 0;
  let totalDepenses = 0;
  let coutMarchandises = 0;
  let totalDettes = 0;

  ventes.forEach(function(vente) {
    totalVentes += Number(vente.total) || 0;

    coutMarchandises +=
      (Number(vente.prixAchat) || 0) *
      (Number(vente.quantite) || 0);
  });

  depenses.forEach(function(depense) {
    totalDepenses += Number(depense.montant) || 0;
  });

  dettes.forEach(function(dette) {
    totalDettes += Math.max(
      0,
      (Number(dette.montant) || 0) - (Number(dette.paye) || 0)
    );
  });

  const benefice = totalVentes - coutMarchandises - totalDepenses;

  document.getElementById("bilan-ventes").textContent =
    formaterFCFA(totalVentes);

  document.getElementById("bilan-depenses").textContent =
    formaterFCFA(totalDepenses);

  document.getElementById("bilan-benefice").textContent =
    formaterFCFA(benefice);

  document.getElementById("bilan-dettes").textContent =
    formaterFCFA(totalDettes);
}


/* =========================================
   15. PARAMETRES DU COMMERCE
========================================= */

const formCommerce = document.getElementById("form-commerce");
const nomBoutique = document.getElementById("nom-boutique");
const typeCommerce = document.getElementById("type-commerce");
const logoCommerce = document.getElementById("logo-commerce");
const messageCommerce = document.getElementById("message-commerce");
const titreCommerce = document.getElementById("nom-commerce");

nomBoutique.value = commerce.nom || "";
typeCommerce.value = commerce.type || "";

titreCommerce.textContent = commerce.nom || "Gestion Boutique";

function enregistrerCommerce() {
  enregistrer("commerce", commerce);
  sauvegarderDansCloud("commerce", commerce);

  titreCommerce.textContent = commerce.nom || "Gestion Boutique";

  messageCommerce.textContent =
    "Informations enregistrées avec succès !";
}

formCommerce.addEventListener("submit", function(event) {
  event.preventDefault();

  commerce.nom = nomBoutique.value.trim();
  commerce.type = typeCommerce.value;

  const fichierLogo = logoCommerce.files[0];

  if (fichierLogo) {
    if (!fichierLogo.type.startsWith("image/")) {
      alert("Veuillez sélectionner une image.");
      return;
    }

    const lecteur = new FileReader();

    lecteur.onload = function() {
      commerce.logo = lecteur.result;
      enregistrerCommerce();
    };

    lecteur.onerror = function() {
      alert("Impossible de lire le fichier image.");
    };

    lecteur.readAsDataURL(fichierLogo);
  } else {
    enregistrerCommerce();
  }
});


/* =========================================
   16. INITIALISATION DE L'APPLICATION
========================================= */

afficherCategories();
afficherProduits();
afficherDepenses();
afficherDettes();
afficherVentes();
afficherHistorique();
afficherBilan();
mettreAJourAccueil();

// On commence toujours sur la page Accueil
ouvrirPage("accueil");

console.log("Gestion Boutique : application chargée avec succès.");


/* =========================================
   17. GESTION DES COMPTES UTILISATEURS
========================================= */

const formInscription = document.getElementById("form-inscription");
const formConnexion = document.getElementById("form-connexion");
const boutonDeconnexion = document.getElementById("bouton-deconnexion");
const boutonMotDePasse = document.getElementById("bouton-mot-de-passe");

const zoneAuthentification = document.getElementById("zone-authentification");
const zoneCompteConnecte = document.getElementById("zone-compte-connecte");
const emailUtilisateur = document.getElementById("email-utilisateur");
const messageAuthentification = document.getElementById("message-authentification");
const statutSynchronisation = document.getElementById("statut-synchronisation");

// Les données qui seront conservées dans le cloud
function obtenirDonneesLocales() {
  return {
    depenses: depenses,
    dettes: dettes,
    ventes: ventes,
    categories: categories,
    produits: produits,
    commerce: commerce
  };
}

function afficherMessageCompte(message) {
  messageAuthentification.textContent = message;
}

// Inscription
formInscription.addEventListener("submit", async function(event) {
  event.preventDefault();

  const email = document.getElementById("email-inscription").value.trim();
  const motDePasse = document.getElementById("motdepasse-inscription").value;

  try {
    await createUserWithEmailAndPassword(auth, email, motDePasse);
    afficherMessageCompte("Compte créé avec succès !");
    formInscription.reset();
  } catch (erreur) {
    afficherMessageCompte("Erreur : " + erreur.message);
  }
});

// Connexion
formConnexion.addEventListener("submit", async function(event) {
  event.preventDefault();

  const email = document.getElementById("email-connexion").value.trim();
  const motDePasse = document.getElementById("motdepasse-connexion").value;

  try {
    await signInWithEmailAndPassword(auth, email, motDePasse);
    afficherMessageCompte("Connexion réussie !");
    formConnexion.reset();
  } catch (erreur) {
    afficherMessageCompte("Identifiants incorrects ou problème de connexion.");
    console.error(erreur);
  }
});

// Mot de passe oublié
boutonMotDePasse.addEventListener("click", async function() {
  const email = document.getElementById("email-connexion").value.trim();

  if (!email) {
    alert("Entre d'abord ton adresse e-mail dans le formulaire de connexion.");
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);
    afficherMessageCompte("Un e-mail de réinitialisation a été envoyé.");
  } catch (erreur) {
    afficherMessageCompte("Impossible d'envoyer l'e-mail de réinitialisation.");
    console.error(erreur);
  }
});

// Déconnexion
boutonDeconnexion.addEventListener("click", async function() {
  try {
    await signOut(auth);
    afficherMessageCompte("Tu es déconnecté.");
  } catch (erreur) {
    afficherMessageCompte("Erreur lors de la déconnexion.");
  }
});


/* =========================================
   18. SAUVEGARDE ET RECUPERATION CLOUD
========================================= */

const nomsCollections = [
  "depenses",
  "dettes",
  "ventes",
  "categories",
  "produits",
  "commerce"
];

function referenceDonnee(uid, nomCollection) {
  return doc(db, "utilisateurs", uid, "donnees", nomCollection);
}

async function sauvegarderDansCloud(nomCollection, donnees) {
  if (!utilisateurConnecte || !synchronisationActive) return;

  try {
    await setDoc(
      referenceDonnee(utilisateurConnecte.uid, nomCollection),
      {
        valeur: donnees,
        modifieLe: new Date().toISOString()
      }
    );

    statutSynchronisation.textContent = "Données sauvegardées en ligne.";
  } catch (erreur) {
    statutSynchronisation.textContent =
      "Sauvegarde en ligne impossible. Les données restent sur cet appareil.";
    console.error("Erreur de sauvegarde :", erreur);
  }
}

async function recupererDonneesCloud(uid) {
  const resultats = await Promise.all(
    nomsCollections.map(async function(nom) {
      const resultat = await getDoc(referenceDonnee(uid, nom));

      return {
        nom: nom,
        existe: resultat.exists(),
        valeur: resultat.exists() ? resultat.data().valeur : undefined
      };
    })
  );

  return resultats;
}

function appliquerDonneesLocales(donnees) {
  depenses = Array.isArray(donnees.depenses) ? donnees.depenses : [];
  dettes = Array.isArray(donnees.dettes) ? donnees.dettes : [];
  ventes = Array.isArray(donnees.ventes) ? donnees.ventes : [];
  categories = Array.isArray(donnees.categories) ? donnees.categories : [];
  produits = Array.isArray(donnees.produits) ? donnees.produits : [];

  commerce = donnees.commerce &&
    typeof donnees.commerce === "object" &&
    !Array.isArray(donnees.commerce)
      ? donnees.commerce
      : { nom: "", type: "", logo: "" };

  enregistrer("depenses", depenses);
  enregistrer("dettes", dettes);
  enregistrer("ventes", ventes);
  enregistrer("categories", categories);
  enregistrer("produits", produits);
  enregistrer("commerce", commerce);

  nomBoutique.value = commerce.nom || "";
  typeCommerce.value = commerce.type || "";
  titreCommerce.textContent = commerce.nom || "Gestion Boutique";

  afficherCategories();
  afficherProduits();
  afficherDepenses();
  afficherDettes();
  afficherVentes();
  afficherHistorique();
  afficherBilan();
  mettreAJourAccueil();
}

async function synchroniserConnexion(utilisateur) {
  utilisateurConnecte = utilisateur;
  synchronisationActive = false;

  if (!utilisateur) {
    zoneAuthentification.hidden = false;
    zoneCompteConnecte.hidden = true;
    emailUtilisateur.textContent = "";
    statutSynchronisation.textContent = "";
    return;
  }

  zoneAuthentification.hidden = true;
  zoneCompteConnecte.hidden = false;
  emailUtilisateur.textContent = "Connecté : " + utilisateur.email;
  statutSynchronisation.textContent = "Vérification des données en ligne...";

  try {
    const resultats = await recupererDonneesCloud(utilisateur.uid);
    const cloudExiste = resultats.some(function(item) {
      return item.existe;
    });

    if (cloudExiste) {
      const donnees = {};

      resultats.forEach(function(item) {
        if (item.existe) {
          donnees[item.nom] = item.valeur;
        }
      });

      appliquerDonneesLocales(donnees);
      synchronisationActive = true;
      statutSynchronisation.textContent =
        "Données récupérées depuis Firebase.";
    } else {
      const donneesLocales = obtenirDonneesLocales();

      const donneesLocalesExistantes =
        depenses.length > 0 ||
        dettes.length > 0 ||
        ventes.length > 0 ||
        categories.length > 0 ||
        produits.length > 0 ||
        Boolean(commerce.nom);

      if (donneesLocalesExistantes) {
        const confirmer = confirm(
          "Aucune sauvegarde n'existe encore pour ce compte. " +
          "Veux-tu envoyer les données de cet appareil vers ton compte ?"
        );

        if (!confirmer) {
          statutSynchronisation.textContent =
            "Importation annulée. Les données de cet appareil restent intactes. " +
            "Aucune synchronisation n'est activée.";
          return;
        }
      }

      synchronisationActive = true;

      for (const nom of nomsCollections) {
        await sauvegarderDansCloud(nom, donneesLocales[nom]);
      }

      statutSynchronisation.textContent =
        "Première sauvegarde terminée.";
    }

  } catch (erreur) {
    synchronisationActive = false;
    statutSynchronisation.textContent =
      "Impossible de récupérer les données. Vérifie ta connexion.";
    console.error("Erreur de synchronisation :", erreur);
  }
}

// Détecter automatiquement les connexions et déconnexions
onAuthStateChanged(auth, synchroniserConnexion);

