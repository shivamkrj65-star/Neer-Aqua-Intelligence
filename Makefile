.PHONY: install demo backend frontend test

install:
	cd backend && pip install -r requirements.txt
	cd frontend && npm install

backend:
	cd backend && python -m uvicorn app.main:app --reload --port 8000

frontend:
	cd frontend && npm run dev

demo:
	@echo "Starting Neer backend (8000) and frontend (5173)..."
	@bash -c 'trap "kill 0" EXIT; (cd backend && python -m uvicorn app.main:app --port 8000) & (cd frontend && npm run dev) & wait'

test:
	cd backend && pytest
	cd frontend && npm test
