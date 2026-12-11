// 1. Les données (on relit ce qui a déjà été enregistré)
let depenses = JSON.parse(localStorage.getItem("depenses")) || [];

// 2. Les éléments de la page
const formDepense = document.getElementById("form-depense");
const listeDepenses = document.getElementById("liste-depenses");
const totalDepenses = document.getElementById("total-depenses");

// 3. Afficher un montant en FCFA
function formaterFCFA(montant) {
  return montant.toLocaleString("fr-FR") + " FCFA";
}

// 4. Afficher la liste et le total
function afficherDepenses() {
  listeDepenses.innerHTML = "";
  let total = 0;

  depenses.forEach(function (depense) {
    total += depense.montant;

    const li = document.createElement("li");

    const texte = document.createElement("span");
    texte.textContent = depense.libelle + " (" + depense.categorie + ") : " + formaterFCFA(depense.montant);

    const bouton = document.createElement("button");
    bouton.textContent = "Supprimer";
    bouton.className = "supprimer";
    bouton.addEventListener("click", function () {
      supprimerDepense(depense.id);
    });

    li.append(texte, bouton);
    listeDepenses.appendChild(li);
  });

  totalDepenses.textContent = formaterFCFA(total);
}

// 5. Enregistrer dans le navigateur
function sauvegarderDepenses() {
  localStorage.setItem("depenses", JSON.stringify(depenses));
}

// 6. Ajouter une dépense
formDepense.addEventListener("submit", function (event) {
  event.preventDefault(); // empêche la page de se recharger

  depenses.push({
    id: Date.now(),
    libelle: document.getElementById("libelle").value.trim(),
    montant: Number(document.getElementById("montant").value),
    categorie: document.getElementById("categorie").value
  });

  sauvegarderDepenses();
  afficherDepenses();
  formDepense.reset();
});

// 7. Supprimer une dépense
function supprimerDepense(id) {
  depenses = depenses.filter(function (depense) {
    return depense.id !== id;
  });
  sauvegarderDepenses();
  afficherDepenses();
}

// 8. Au chargement de la page
afficherDepenses();

// 9. Le graphique des dépenses par catégorie
let graphique = null;

function afficherGraphique() {
  // On additionne les montants de chaque catégorie
  const totaux = {};
  depenses.forEach(function (depense) {
    totaux[depense.categorie] = (totaux[depense.categorie] || 0) + depense.montant;
  });

  // On efface l'ancien graphique avant d'en dessiner un nouveau
  if (graphique) {
    graphique.destroy();
  }

  graphique = new Chart(document.getElementById("graphique"), {
    type: "bar",
    data: {
      labels: Object.keys(totaux),
      datasets: [{
        label: "Montant en FCFA",
        data: Object.values(totaux),
        backgroundColor: "#14532d"
      }]
    },
    options: {
      scales: {
        y: { beginAtZero: true }
      }
    }
  });
}

afficherGraphique();


// 5. Enregistrer dans le navigateur
function sauvegarderDepenses() {
  localStorage.setItem("depenses", JSON.stringify(depenses));
  afficherGraphique();
}
// 10. Les dettes des clients
let dettes = JSON.parse(localStorage.getItem("dettes")) || [];

const formDette = document.getElementById("form-dette");
const listeDettes = document.getElementById("liste-dettes");
const totalDettes = document.getElementById("total-dettes");

function afficherDettes() {
  listeDettes.innerHTML = "";
  let total = 0;

  dettes.forEach(function (dette) {
    const reste = dette.montant - dette.paye;
    total += reste;

    const li = document.createElement("li");

    const texte = document.createElement("span");
    texte.textContent = dette.client + " : doit " + formaterFCFA(dette.montant) +
      ", payé " + formaterFCFA(dette.paye) +
      ", reste " + formaterFCFA(reste);

    const bouton = document.createElement("button");
    if (reste > 0) {
      bouton.textContent = "Payer";
      bouton.addEventListener("click", function () {
        payerDette(dette.id);
      });
    } else {
      bouton.textContent = "Soldée, retirer";
      bouton.className = "supprimer";
      bouton.addEventListener("click", function () {
        supprimerDette(dette.id);
      });
    }

    li.append(texte, bouton);
    listeDettes.appendChild(li);
  });

  totalDettes.textContent = formaterFCFA(total);
}

function sauvegarderDettes() {
  localStorage.setItem("dettes", JSON.stringify(dettes));
  afficherDettes();
}

formDette.addEventListener("submit", function (event) {
  event.preventDefault();

  dettes.push({
    id: Date.now(),
    client: document.getElementById("client").value.trim(),
    montant: Number(document.getElementById("montant-dette").value),
    paye: 0
  });

  sauvegarderDettes();
  formDette.reset();
});

function payerDette(id) {
  const dette = dettes.find(function (d) {
    return d.id === id;
  });
  const reste = dette.montant - dette.paye;

  const saisie = prompt("Montant payé (reste : " + formaterFCFA(reste) + ")");
  if (saisie === null) return; // le bouton Annuler a été cliqué

  const versement = Number(saisie);
  if (!(versement > 0 && versement <= reste)) {
    alert("Entre un montant entre 1 et " + reste);
    return;
  }

  dette.paye += versement;
  sauvegarderDettes();
}

function supprimerDette(id) {
  dettes = dettes.filter(function (d) {
    return d.id !== id;
  });
  sauvegarderDettes();
}

afficherDettes();