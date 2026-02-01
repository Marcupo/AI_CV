# Déploiement Local - AI-Native CV Generator

Ce guide vous guide pas à pas pour installer et lancer l'application en local.

## 📋 Pré-requis

### Windows
- Python 3.12+ (https://www.python.org/downloads/)
- Node.js 18+ (https://nodejs.org/)
- Git (optionnel, pour la mise à jour)

### Linux / macOS
```bash
# Vérifier les versions
python3 --version  # >= 3.12
node --version     # >= 18
npm --version      # >= 9
```

### OpenRouter API Key
1. Allez sur https://openrouter.ai
2. Créez un compte
3. Générez une clé API (Settings → API Keys)
4. Copiez la clé (format: `sk-or-v1-...`)

## ⚡ Installation Rapide

### Option 1: Script automatique (recommandé)

**Windows:**
```cmd
double-cliquez sur install.bat
```

**Linux / macOS:**
```bash
chmod +x install.sh
./install.sh
```

### Option 2: Manuel

#### 1. Préparer les dossiers
```bash
cd ProjectPostulationAuto
mkdir -p storage/vectors imports exports
```

#### 2. Backend Python
```bash
cd backend
python3 -m venv venv

# Windows
venv\Scripts\activate
# Linux/macOS
source venv/bin/activate

pip install -r requirements.txt
```

#### 3. Frontend Node.js
```bash
cd ../frontend
npm install
```

#### 4. Configuration
```bash
cd ..
echo "OPENROUTER_API_KEY=votre_clé_api" > backend/.env
echo "MODEL=anthropic/claude-3.5-sonnet" >> backend/.env
```

## 🚀 Démarrage

### Étape 1: Démarrer le Backend

**Windows (option recommandée):**
```cmd
démarrer.bat
```

**Manuellement:**
```bash
cd backend
python main.py
```

**Résultat attendu:**
```
==================================================
AI-Native CV Generator - Penta-Agents System
==================================================

Storage path: ./storage
Model: anthropic/claude-3.5-sonnet
Cache enabled: true
==================================================

API starting at http://localhost:8000
Frontend running at http://localhost:3000
```

### Étape 2: Démarrer le Frontend

Ouvrez un **nouveau terminal** (ne fermez pas celui du backend).

**Windows (option recommandée):**
```cmd
lancer_frontend.bat
```

**Manuellement:**
```bash
cd frontend
npm run dev
```

**Résultat attendu:**
```
✓ Ready in 2.3s
✓ Local: http://localhost:3000
```

### Étape 3: Ouvrir l'application

Ouvrez votre navigateur sur:
- **http://localhost:3000** - Page d'accueil
- **http://localhost:3000/settings** - Configuration API
- **http://localhost:3000/canvas** - Interface Canvas

## 🎯 Utilisation

### Première Configuration

1. Allez sur http://localhost:3000/settings
2. Collez votre **OpenRouter API Key**
3. Sélectionnez un modèle (recommandé: `anthropic/claude-3.5-sonnet`)
4. Cliquez sur **"Save Settings"**

### Générer un CV

1. Allez sur http://localhost:3000/canvas
2. **Collez l'offre d'emploi** dans le premier champ
3. Optionnel: Ajoutez du contexte personnel
4. Cliquez sur **"Upload Documents"** pour ajouter vos CVs existants
5. Cliquez sur **"Generate CV with Penta-Agents"**

### Ajouter des Documents (RAG)

**Méthode 1: Upload via l'interface**
- Cliquez sur le bouton d'upload
- Sélectionnez vos fichiers (.txt, .md, .pdf)
- Les documents sont indexés automatiquement

**Méthode 2: Dossier `imports`**
- Placez vos fichiers dans le dossier `./imports`
- L'application les scanne automatiquement
- Fichiers traités déplacés dans `./imports/processed`

### Suivre les Agents

Pendant la génération, observez:
- **Logs en temps réel** à droite
- **Process étape par étape:**
  1. Analyste: extrait les mots-clés
  2. Writer: rédige le contenu
  3. Auditor: vérifie les preuves
  4. Interrogateur: identifie les manques
  5. Gatekeeper: valide le PDF

### Exporter le CV

Une fois terminé:
1. **Tab "PDF Preview"**: Visualisation du CV
2. **Boutons de téléchargement:**
   - "Download PDF": Exporte le PDF
   - "Download Text": Exporte en texte brut
3. Fichiers sauvegardés dans `./exports/`

## 🔧 Problèmes Courants

### "Service not initialized"
**Cause:** La clé API OpenRouter n'est pas configurée
**Solution:** Allez dans Settings → Configurez l'API key → Sauvegardez

### "Typst not found"
**Cause:** Typst n'est pas installé
**Solution:** Le système utilise un fallback automatique (WeasyPrint ou export texte)

### "Connection refused"
**Cause:** Un des serveurs n'a pas démarré
**Solution:**
- Vérifiez que le backend tourne sur http://localhost:8000
- Vérifiez que le frontend tourne sur http://localhost:3000
- Redémarrez les deux serveurs

### "Rate limit exceeded"
**Cause:** Limite d'API OpenRouter atteinte
**Solution:**
- Attendez quelques minutes
- Ou changez de modèle (moins cher)
- Vérifiez votre quota sur https://openrouter.ai

### Documents non uploadés
**Cause:** Fichier non supporté ou erreur d'upload
**Solution:**
- Vérifiez les extensions: .txt, .md, .pdf
- Vérifiez la taille (max 10MB par fichier)
- Regardez les logs du backend

## 📊 Vérifier le Système

### API Health Check
```bash
curl http://localhost:8000/health
```

### Documents Indexés
```bash
curl http://localhost:8000/documents
```

### Statistiques
```bash
curl http://localhost:8000/stats
```

## 🗑️ Nettoyage

### Supprimer les documents
```bash
# Via l'interface: Settings → Clear Documents
# Ou via API:
curl -X POST http://localhost:8000/clear-documents
```

### Supprimer l'index vectoriel
```bash
# Supprimer manuellement
rm -rf storage/vectors/*
```

### Réinstaller
```bash
# Supprimer et relancer
rm -rf backend/venv frontend/node_modules
./install.sh  # ou install.bat
```

## 🔄 Mise à Jour

### Backend
```bash
cd backend
source venv/bin/activate
pip install -r requirements.txt --upgrade
```

### Frontend
```bash
cd frontend
npm install
```

## 📚 Documentation

- **API Reference**: `http://localhost:8000/docs` (Swagger UI)
- **Agent Logs**: Console du backend + UI Frontend
- **Storage**: Dossier `./storage/`
- **Exports**: Dossier `./exports/`

## 💡 Conseils

### Performance
- Gardez les documents sous 10MB chacun
- Utilisez des chunks de taille 500-1000 mots
- Activez le cache pour économiser des tokens

### Coûts API
- **Claude 3.5 Sonnet**: ~$3 par million de tokens
- **GPT-4o Mini**: ~$0.15 par million de tokens
- **Gemini Flash**: ~$0.075 par million de tokens

### Optimisation
- Utilisez `MODEL=anthropic/claude-3.5-sonnet` pour la qualité
- Utilisez `MODEL=openai/gpt-4o-mini` pour économiser
- Activez `CACHE_ENABLED=true` pour éviter les re-paiements

## 🆘 Support

### Logs Debug
**Backend:**
- Terminal où `main.py` a démarré
- Fichier: `storage/logs/backend.log` (à créer)

**Frontend:**
- Terminal où `npm run dev` a démarré
- Navigateur: F12 → Console

### Erreurs Courantes
1. **Import errors**: Vérifier les dépendances Python
2. **Build errors**: Vérifier Node.js version
3. **Network errors**: Vérifier ports 3000 et 8000
4. **API errors**: Vérifier la clé OpenRouter

## 🎯 Checklist de Démarrage

- [ ] Python 3.12+ installé
- [ ] Node.js 18+ installé
- [ ] OpenRouter API Key générée
- [ ] Dossiers `storage/`, `imports/`, `exports/` créés
- [ ] `backend/.env` configuré
- [ ] Backend démarré (http://localhost:8000)
- [ ] Frontend démarré (http://localhost:3000)
- [ ] Page Settings configurée
- [ ] Premier document uploadé
- [ ] CV généré avec succès

## 📝 Notes

- L'application fonctionne 100% en local
- Aucune donnée n'est envoyée vers des serveurs tiers (sauf OpenRouter API)
- Tous les fichiers sont stockés dans `./storage/`
- L'historique est conservé entre les sessions
- Le cache évite les coûts répétitifs

---

**Bonne génération ! 🚀**