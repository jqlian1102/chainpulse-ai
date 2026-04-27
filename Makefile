.PHONY: up down restart rebuild logs ps migrate shell-api shell-web shell-analysis clean nuke bootstrap

COMPOSE ?= docker compose

bootstrap:
	@./scripts/bootstrap.sh

up:
	$(COMPOSE) up -d --build

down:
	$(COMPOSE) down

restart:
	$(COMPOSE) restart

rebuild:
	$(COMPOSE) build --no-cache
	$(COMPOSE) up -d

logs:
	$(COMPOSE) logs -f --tail=200

ps:
	$(COMPOSE) ps

migrate:
	$(COMPOSE) run --rm migrate

shell-api:
	$(COMPOSE) exec api sh

shell-web:
	$(COMPOSE) exec web sh

shell-analysis:
	$(COMPOSE) exec analysis sh

clean:
	$(COMPOSE) down -v

nuke:
	$(COMPOSE) down -v --rmi local --remove-orphans
