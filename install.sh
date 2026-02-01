#!/bin/bash

echo "=================================================="
echo "AI-Native CV Generator - Installation"
echo "=================================================="
echo

# Vérifier Python
if ! command -v python3 &> /dev/null; then
    echo "Erreur: Python3 n'est pas installé"
    exit 1
fi

# Vérifier Node.js
if ! command -v node &> /dev/null; then
    echo "Erreur: Node.js n'est pas installé"
    exit 1
fi

echo "[1/5] Création des dossiers de stockage..."
mkdir -p storage/vectors
mkdir -p imports
mkdir -p exports
echo "OK"

echo
echo "[2/5] Installation du backend Python..."
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
echo "OK"

echo
echo "[3/5] Installation du frontend Node.js..."
cd ../frontend
npm install
echo "OK"

echo
echo "[4/5] Configuration..."
cd ..
if [ ! -f "backend/.env" ]; then
    cat > backend/.env << EOF
OPENROUTER_API_KEY=your_openrouter_api_key_here
MODEL=anthropic/claude-3.5-sonnet
EOF
    echo
    echo "ATTENTION: Modifiez backend/.env avec votre clé API OpenRouter"
fi

echo
echo "[5/5] Création des scripts..."
cat > demarrer.sh << EOF
#!/bin/bash
cd backend
source venv/bin/activate
python main.py
EOF
chmod +x demarrer.sh

cat > lancer_frontend.sh << EOF
#!/bin/bash
cd frontend
npm run dev
EOF
chmod +x lancer_frontend.sh

echo
echo "=================================================="
echo "Installation terminée !"
echo "=================================================="
echo
echo "POUR DEMARRER:"
echo "1. Modifiez backend/.env avec votre clé API OpenRouter"
echo "2. Lancez: ./demarrer.sh"
echo "3. Dans un nouveau terminal: ./lancer_frontend.sh"
echo "4. Ouvrez http://localhost:3000 dans votre navigateur"
echo
echo "Scripts créés:"
echo "- demarrer.sh: Lance le serveur backend"
echo "- lancer_frontend.sh: Lance le frontend"
echo
echo "=================================================="
