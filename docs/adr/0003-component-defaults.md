# 3. Where a component's numbers come from

- **Status:** accepted
- **Date:** 2026-12-27

## Context

193 components shared 8 sets of numbers, so PostgreSQL, DynamoDB and Snowflake
behaved the same. Most had nowhere for requests to wait, so short bursts lost
nothing and response times stayed flat until 100% load.

## Decision

Every component has a profile in `src/lib/simulation/profiles.ts`:

- **A kind**, shared by similar technologies, with round numbers for one copy. These
  are **our estimates**, and each says what it assumes.
- **What its maker publishes**, if anything: a documented limit or their own speed
  test, with the link. It wins over the estimate. Each was read on the maker's page
  on 27 December 2026. If the page had no number or could not be read, the estimate
  stays (PayPal, Adyen, Salesforce, Google Maps, Gemini, Mistral, Mailgun, Algolia,
  Kong, Istio, Elasticsearch, RabbitMQ, NATS).

The settings show both, so nobody takes a guess for a fact. A test fails when a
component in the catalog has no profile.

- Servers keep 511 requests waiting, the default of Node, nginx and Redis. Services
  with a quota (Lambda, DynamoDB) refuse at once instead.
- Components limited by how many they run at once (`runs` in the file) state that number and
  the time each takes, and no speed: functions, workers, Cassandra, Snowflake, Redshift,
  ClickHouse, SQLite, model servers. See ADR 2.
- PostgreSQL holds 100 connections and MariaDB 151, their defaults. It matters once queries
  are slow. MySQL's page could not be read, so it uses the estimate.
- Functions share one limit for the whole account, so they have no copies to add.
- Kafka and MSK start with 12 partitions, our estimate. Kafka itself makes 1 unless told otherwise.
- SQLite is one file on one machine, so it has no copies either.
- How load balancers notice a server that is down follows the defaults of AWS, HAProxy,
  Traefik, Caddy and nginx. The rest use Google's, also Cloudflare, which publishes none.
- Limits that depend on a plan use the entry plan, and say so.
- Limits are per account or per key. Two Stripe cards in one diagram each get 100/s.
- Components people add themselves use the general one of their kind.

## Consequences

- Saved projects and shared links store only what people changed, so everything they
  left alone now behaves differently.
- Published limits change. Check the links again before each large release.
