SHELL := /bin/sh
DC := docker compose
APP := $(DC) exec -T app
FRONTEND := $(DC) exec -T frontend
PROD := $(DC) --env-file .env.production -f compose.prod.yaml

.DEFAULT_GOAL := help

.PHONY: help setup build up down restart ps logs shell artisan composer migrate fresh test-db \
	backend-lint backend-analyse backend-test backend-test-mysql frontend-lint frontend-typecheck \
	frontend-test frontend-build docs-lint test lint analyse format check \
	prod-build prod-up prod-down prod-logs prod-migrate smoke-prod

help: ## List available commands
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-20s %s\n", $$1, $$2}'

setup: ## First run: prepare .env, build images, start the stack, install dependencies, migrate
	sh ./scripts/setup.sh

build: ## Build development images
	$(DC) build

up: ## Start the development stack in the background
	$(DC) up -d --wait

down: ## Stop the stack (keeps MySQL data and dependency volumes)
	$(DC) down

restart: ## Restart all services
	$(DC) restart

ps: ## Show service status and health
	$(DC) ps

logs: ## Follow logs from all services
	$(DC) logs -f --tail=100

shell: ## Open a shell inside the app container
	$(DC) exec app sh

artisan: ## Run an Artisan command, e.g. make artisan CMD="route:list"
	$(APP) php artisan $(CMD)

composer: ## Run Composer in the app container, e.g. make composer CMD="install"
	$(APP) composer $(CMD)

migrate: ## Run database migrations
	$(APP) php artisan migrate --force

fresh: ## Drop all tables and re-run migrations
	$(APP) php artisan migrate:fresh --force

backend-lint: ## Check PHP formatting with Pint
	$(APP) composer lint

backend-analyse: ## Run Larastan static analysis
	$(APP) composer analyse

backend-test: ## Run Pest tests (SQLite in memory)
	$(APP) php artisan test

test-db: ## Create the dedicated MySQL test database and grants (veyra_test)
	$(DC) exec -T mysql sh /docker-entrypoint-initdb.d/10-create-test-database.sh

backend-test-mysql: ## Run Pest tests against MySQL (veyra_test; run `make test-db` once)
	$(APP) composer test:mysql

frontend-lint: ## Run ESLint and Prettier checks
	$(FRONTEND) npm run lint
	$(FRONTEND) npm run format:check

frontend-typecheck: ## Type-check the frontend
	$(FRONTEND) npm run typecheck

frontend-test: ## Run Vitest tests
	$(FRONTEND) npm run test

frontend-build: ## Build the production frontend bundle
	$(FRONTEND) npm run build

docs-lint: ## Validate the OpenAPI 3.1 contract with Redocly
	$(FRONTEND) npm run docs:lint

test: backend-test frontend-test ## Run backend and frontend test suites

lint: backend-lint frontend-lint ## Check backend and frontend formatting/linting

analyse: backend-analyse ## Run backend static analysis

format: ## Auto-format PHP and frontend code
	$(APP) composer format
	$(FRONTEND) npm run format

check: lint analyse docs-lint test frontend-typecheck frontend-build ## Run every quality gate

prod-build: ## Build production images
	$(PROD) build

prod-up: ## Start the production stack (requires .env.production)
	$(PROD) up -d --wait

prod-down: ## Stop the production stack
	$(PROD) down

prod-logs: ## Follow production logs
	$(PROD) logs -f --tail=100

prod-migrate: ## Run migrations in the production stack
	$(PROD) run --rm app php artisan migrate --force

smoke-prod: ## Build and smoke-test the production stack in isolation
	sh ./scripts/smoke-prod.sh
