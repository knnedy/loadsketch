import type { NodeCategory } from "@/lib/topology/types";
import { resolveNode, type NodeOverrides, type PresetKey } from "./presets";

export interface Source {
  // "limit" is a limit or default the maker documents. "test" is a speed they
  // measured themselves.
  basis: "limit" | "test";
  says: string;
  url: string;
}

export interface Profile {
  preset: PresetKey;
  defaults: NodeOverrides;
  // What we assumed for everything the maker doesn't publish.
  estimate: string;
  // One limit for the whole account, so more copies is not a thing.
  single?: boolean;
  // One file on one machine, so it can't have copies.
  alone?: boolean;
  source?: Source;
  // How a load balancer finds out that a server is down.
  checks?: Omit<Source, "basis">;
}

interface Kind {
  preset: PresetKey;
  defaults: NodeOverrides;
  estimate: string;
  single?: boolean;
  alone?: boolean;
  ids: string[];
}

// Node, nginx and Redis all keep 511 connections waiting unless told otherwise.
const LINE = 511;
// What one server can keep open while it waits for others.
const MANY = 1000;

// What it runs at once is its only limit. The requests a second follow from how
// long each one takes.
const runs = (atOnce: number, latencyMs: number, buffer = 0): NodeOverrides => ({
  capacity: Infinity,
  atOnce,
  latencyMs,
  buffer,
});

const SMALL_SERVER = "one server with about 4 cores";

// Every component belongs to one kind. The numbers are round on purpose: they
// are our estimates, for one copy.
const KINDS: Kind[] = [
  {
    preset: "client",
    defaults: {},
    estimate: "100 requests a second, to start from.",
    ids: ["client", "browser", "mobile-app", "iot-device", "partner-system", "scheduled-job", "bots", "desktop-app"],
  },

  // Networking
  {
    preset: "loadBalancer",
    defaults: { capacity: 30_000, latencyMs: 1, buffer: LINE },
    estimate: `${SMALL_SERVER} passing on small requests.`,
    ids: ["load-balancer", "reverse-proxy", "traefik", "envoy", "caddy"],
  },
  {
    preset: "loadBalancer",
    defaults: { capacity: 100_000, latencyMs: 1, buffer: LINE },
    estimate: `${SMALL_SERVER}, far below what it does on a big one.`,
    ids: ["haproxy"],
  },
  {
    preset: "loadBalancer",
    defaults: { capacity: 100_000, latencyMs: 2, buffer: LINE },
    estimate: "a hosted service that grows with your traffic.",
    ids: ["aws-alb", "cloudflare-lb"],
  },
  {
    preset: "loadBalancer",
    defaults: { capacity: 10_000, latencyMs: 3, buffer: LINE },
    estimate: "a small proxy beside each service.",
    ids: ["istio"],
  },
  {
    preset: "gateway",
    defaults: { capacity: 10_000, latencyMs: 5, buffer: LINE },
    estimate: `${SMALL_SERVER} that checks each request and passes it on.`,
    ids: ["api-gateway", "kong"],
  },
  {
    preset: "gateway",
    defaults: { capacity: 3000, latencyMs: 10, buffer: LINE },
    estimate: `${SMALL_SERVER} that splits a query and joins the answers.`,
    ids: ["graphql-gateway"],
  },
  {
    preset: "gateway",
    defaults: { capacity: 100_000, latencyMs: 2 },
    estimate: "a quick check that rarely runs out of room.",
    ids: ["rate-limiter", "cloudflare-waf", "aws-waf", "aws-api-gateway"],
  },
  {
    preset: "gateway",
    defaults: { capacity: 100_000, latencyMs: 10 },
    estimate: "a hosted service with room for almost anything.",
    ids: ["dns-generic", "aws-route53"],
  },
  {
    preset: "external",
    defaults: { latencyMs: 200 },
    estimate: "about 0.2 seconds for the check.",
    ids: ["captcha"],
  },
  {
    preset: "cache",
    defaults: { capacity: 100_000, latencyMs: 10, hitRatio: 0.9, passesOn: false },
    estimate: "nine in ten requests answered near the visitor, from 10,000 different things. Visitors reach your servers through it, so nothing gets past it while it is down.",
    ids: ["cdn", "cloudflare-cdn", "aws-cloudfront", "fastly", "akamai"],
  },

  // Compute
  {
    preset: "compute",
    defaults: { capacity: 1000, latencyMs: 20, buffer: LINE, atOnce: MANY },
    estimate: `${SMALL_SERVER} doing light work. It works on 20 requests at a time, and up to 1,000 with those that wait for something else.`,
    ids: ["api-server", "microservice", "container", "docker", "aws-ec2", "aws-ecs", "aws-fargate", "aws-eks", "azure-app-service", "fly", "railway", "render", "heroku", "nodejs", "nestjs", "fastapi"],
  },
  {
    preset: "compute",
    defaults: { capacity: 500, latencyMs: 40, buffer: LINE, atOnce: MANY },
    estimate: `${SMALL_SERVER} building pages, 20 at a time, and up to 1,000 with those that wait for something else.`,
    ids: ["nextjs-server", "aws-amplify"],
  },
  {
    preset: "compute",
    defaults: { capacity: 300, latencyMs: 40, buffer: LINE, atOnce: 12 },
    estimate: `${SMALL_SERVER} running 12 worker processes. Each does one request at a time and waits for what it calls.`,
    ids: ["python", "django", "rails", "laravel"],
  },
  {
    preset: "compute",
    defaults: { capacity: 3000, latencyMs: 10, buffer: LINE, atOnce: MANY },
    estimate: `${SMALL_SERVER} doing light work, 30 requests at a time, and more that wait for something else.`,
    ids: ["spring", "dotnet", "elixir"],
  },
  {
    preset: "compute",
    defaults: { capacity: 10_000, latencyMs: 5, buffer: LINE, atOnce: 10_000 },
    estimate: `${SMALL_SERVER} doing light work. It works on 50 requests at a time, and up to 10,000 with those that wait for something else.`,
    ids: ["go-server", "rust", "websocket-server"],
  },
  {
    preset: "compute",
    defaults: runs(10, 50, LINE),
    estimate: "10 jobs at a time, 50 ms each, and longer when they wait for something else.",
    ids: ["background-worker"],
  },
  {
    preset: "compute",
    defaults: runs(MANY, 100),
    estimate: "100 ms for each request, and room for 1,000 at once. More are refused.",
    single: true,
    ids: ["serverless-function", "aws-lambda", "gcp-functions", "azure-functions", "vercel-functions"],
  },
  {
    preset: "compute",
    defaults: { capacity: 50_000, latencyMs: 10 },
    estimate: "a hosted service that grows with your traffic.",
    ids: ["cloudflare-workers"],
  },
  {
    preset: "compute",
    defaults: runs(80, 50, LINE),
    estimate: "50 ms for each request.",
    ids: ["gcp-cloud-run"],
  },
  {
    preset: "compute",
    defaults: runs(8, 4000, LINE),
    estimate: "8 files at a time, 4 seconds each.",
    ids: ["media-processor"],
  },
  {
    preset: "compute",
    defaults: { capacity: 500, latencyMs: 40, buffer: LINE },
    estimate: "20 workflows started at a time, 40 ms each.",
    ids: ["temporal", "aws-step-functions"],
  },
  {
    preset: "compute",
    defaults: runs(32, 1000, LINE),
    estimate: "a second for each task. The rest wait.",
    ids: ["airflow"],
  },
  {
    preset: "compute",
    defaults: { capacity: 50_000, latencyMs: 10, buffer: 10_000 },
    estimate: "one worker machine reading small records.",
    ids: ["spark", "flink"],
  },

  // Databases
  {
    preset: "database",
    defaults: { capacity: 2000, latencyMs: 5, buffer: 200, atOnce: 100, oneWriter: true },
    estimate: `${SMALL_SERVER}. It works on 10 simple queries at a time, and holds up to 100 when they are slow.`,
    ids: ["sql-database", "postgresql", "mysql", "mariadb", "supabase", "neon", "aws-rds", "planetscale", "timescale"],
  },
  {
    preset: "database",
    defaults: { capacity: 5000, latencyMs: 5, buffer: 500, atOnce: MANY, oneWriter: true },
    estimate: "a mid-sized machine. It works on 25 simple queries at a time, and holds up to 1,000 when they are slow.",
    ids: ["aws-aurora", "sql-server", "oracle", "mongodb", "nosql-database"],
  },
  {
    preset: "database",
    defaults: { capacity: 2000, latencyMs: 10, buffer: 500, atOnce: MANY },
    estimate: "one node of several, which must agree before they answer.",
    ids: ["cockroachdb"],
  },
  {
    preset: "database",
    defaults: runs(1, 2, 200),
    estimate: "one write at a time, 2 ms each.",
    alone: true,
    ids: ["sqlite"],
  },
  {
    preset: "database",
    defaults: { ...runs(1, 2, 200), oneWriter: true },
    estimate: "one write at a time, 2 ms each.",
    ids: ["sqlite-turso"],
  },
  {
    preset: "database",
    defaults: runs(32, 5, 1000),
    estimate: "5 ms for each read, on one node.",
    ids: ["cassandra"],
  },
  {
    preset: "database",
    defaults: { capacity: 40_000, latencyMs: 2, buffer: 1000 },
    estimate: "one node with 8 cores.",
    ids: ["scylladb"],
  },
  {
    preset: "database",
    defaults: { capacity: 40_000, latencyMs: 5, buffer: 0 },
    estimate: "5 ms for each small read. More than the limit is refused.",
    ids: ["dynamodb"],
  },
  {
    preset: "database",
    defaults: { capacity: 10_000, latencyMs: 10, buffer: 0 },
    estimate: "10 ms for each small read. More than it can take is refused.",
    ids: ["cosmosdb", "firestore"],
  },
  {
    preset: "database",
    defaults: { capacity: 1000, latencyMs: 10, buffer: 200, oneWriter: true },
    estimate: `${SMALL_SERVER} following a few links in each query.`,
    ids: ["neo4j"],
  },
  {
    preset: "database",
    defaults: { capacity: 20_000, latencyMs: 5, buffer: 1000 },
    estimate: `${SMALL_SERVER} taking in small measurements.`,
    ids: ["influxdb", "prometheus"],
  },
  {
    preset: "database",
    defaults: runs(10, 50, 100),
    estimate: "10 queries over many rows at a time.",
    ids: ["clickhouse"],
  },
  {
    preset: "database",
    defaults: runs(8, 1000, 100),
    estimate: "a second for each query. The rest wait.",
    ids: ["snowflake"],
  },
  {
    preset: "database",
    defaults: runs(50, 1000, 500),
    estimate: "50 queries at a time, a second each. The rest wait.",
    ids: ["bigquery", "redshift"],
  },

  // Caches
  {
    preset: "cache",
    defaults: { capacity: 100_000, latencyMs: 1, hitRatio: 0.8, buffer: LINE },
    estimate: "one server in the same network, with 8 in 10 lookups found among 10,000 different things.",
    ids: ["cache", "redis", "memcached", "valkey", "aws-elasticache"],
  },
  {
    preset: "cache",
    defaults: { capacity: 10_000, latencyMs: 5, hitRatio: 0.8 },
    estimate: "5 ms over the internet, with 8 in 10 lookups found among 10,000 different things.",
    ids: ["upstash-redis"],
  },
  {
    preset: "cache",
    defaults: { capacity: 100_000, latencyMs: 10, hitRatio: 0.8 },
    estimate: "10 ms from a nearby location, with 8 in 10 lookups found among 10,000 different things.",
    ids: ["cloudflare-kv"],
  },

  // Queues and events
  {
    preset: "queue",
    defaults: { capacity: 10_000, buffer: 100_000 },
    estimate: `${SMALL_SERVER} with small messages kept on disk.`,
    ids: ["queue", "topic", "rabbitmq", "azure-service-bus"],
  },
  {
    preset: "queue",
    defaults: { capacity: 200_000, buffer: 10_000_000, partitions: 12 },
    estimate: "about 10 GB of 1 KB messages kept on one server, in 12 partitions. Kafka itself starts with 1.",
    ids: ["kafka", "aws-msk"],
  },
  {
    preset: "queue",
    defaults: { capacity: 200_000, buffer: 10_000_000 },
    estimate: "about 10 GB of 1 KB messages kept on one server.",
    ids: ["pulsar"],
  },
  {
    preset: "queue",
    defaults: { capacity: 100_000, buffer: 10_000_000 },
    estimate: "a hosted service that keeps far more than you will send.",
    ids: ["sqs", "pubsub", "sns", "eventbridge"],
  },
  {
    preset: "queue",
    defaults: { capacity: 2000, buffer: 10_000_000 },
    estimate: "one shard, which keeps messages for a day or more.",
    ids: ["kinesis"],
  },
  {
    preset: "queue",
    defaults: { capacity: 100_000, buffer: 100_000 },
    estimate: `${SMALL_SERVER} that passes small messages straight on.`,
    ids: ["nats", "mqtt"],
  },

  // Files and search
  {
    preset: "external",
    defaults: { latencyMs: 50 },
    estimate: "50 ms for a small file.",
    ids: ["object-storage", "s3", "cloudflare-r2", "gcs", "blob-storage", "backblaze"],
  },
  {
    preset: "external",
    defaults: { latencyMs: 150 },
    estimate: "150 ms for an image that is already converted.",
    ids: ["cloudinary"],
  },
  {
    preset: "database",
    defaults: { capacity: 2000, latencyMs: 10, buffer: 500 },
    estimate: "one server with fast disks and small files.",
    ids: ["minio", "file-system"],
  },
  {
    preset: "database",
    defaults: { capacity: 1000, latencyMs: 20, buffer: 1000 },
    estimate: "one server with about 8 cores and an index that fits in memory.",
    ids: ["search-engine", "elasticsearch", "opensearch", "solr"],
  },
  {
    preset: "database",
    defaults: { capacity: 1000, latencyMs: 10, buffer: 500 },
    estimate: "one server that keeps its index in memory.",
    ids: ["meilisearch", "typesense"],
  },
  {
    preset: "external",
    defaults: { latencyMs: 30 },
    estimate: "30 ms for a search, over the internet.",
    ids: ["algolia"],
  },

  // Sign-in
  {
    preset: "external",
    defaults: { latencyMs: 100 },
    estimate: "100 ms over the internet.",
    ids: ["auth0", "clerk", "cognito", "firebase-auth", "okta", "workos"],
  },
  {
    preset: "compute",
    defaults: { capacity: 1000, latencyMs: 20, buffer: LINE },
    estimate: `${SMALL_SERVER}, mostly checking sessions.`,
    ids: ["auth-service", "better-auth", "next-auth"],
  },
  {
    preset: "compute",
    defaults: { capacity: 5000, latencyMs: 2, buffer: LINE },
    estimate: `${SMALL_SERVER} checking signatures.`,
    ids: ["custom-jwt"],
  },
  {
    preset: "compute",
    defaults: { capacity: 60, latencyMs: 65, buffer: LINE },
    estimate: "4 cores.",
    ids: ["keycloak"],
  },

  // AI
  {
    preset: "external",
    defaults: { latencyMs: 2000 },
    estimate: "2 seconds for a short answer.",
    ids: ["openai", "anthropic", "gemini", "aws-bedrock", "mistral", "huggingface"],
  },
  {
    preset: "compute",
    defaults: runs(16, 2000, 100),
    estimate: "one graphics card, 16 answers at a time, 2 seconds each.",
    ids: ["model-server"],
  },
  {
    preset: "compute",
    defaults: runs(1, 4000, 512),
    estimate: "4 seconds for each answer.",
    ids: ["ollama"],
  },
  {
    preset: "database",
    defaults: { capacity: 1000, latencyMs: 10, buffer: 200 },
    estimate: "one server with 8 cores and a million vectors.",
    ids: ["vector-database", "qdrant", "weaviate", "milvus"],
  },
  {
    preset: "external",
    defaults: { latencyMs: 50 },
    estimate: "50 ms for a search, over the internet.",
    ids: ["pinecone"],
  },

  // Outside services
  {
    preset: "external",
    defaults: { latencyMs: 200 },
    estimate: "0.2 seconds for each request. Check your own plan.",
    ids: ["outside-api", "slack", "whatsapp", "github", "google-maps"],
  },
  {
    preset: "external",
    defaults: { latencyMs: 500 },
    estimate: "half a second for a payment. Check your own plan.",
    ids: ["stripe", "paypal", "adyen"],
  },
  {
    preset: "external",
    defaults: { latencyMs: 1000 },
    estimate: "a second to ask for a payment. Ask Safaricom about limits.",
    ids: ["daraja-api"],
  },
  {
    preset: "external",
    defaults: { latencyMs: 200 },
    estimate: "0.2 seconds to accept a message, which arrives later.",
    ids: ["twilio", "email-service", "push-notifications", "sendgrid", "resend", "aws-ses", "mailgun"],
  },
  {
    preset: "external",
    defaults: { latencyMs: 400 },
    estimate: "0.4 seconds. Check your own plan.",
    ids: ["shopify", "salesforce", "hubspot"],
  },

  // Monitoring
  {
    preset: "external",
    defaults: { latencyMs: 100 },
    estimate: "0.1 seconds to accept what you send.",
    ids: ["monitoring", "datadog", "sentry", "cloudwatch", "new-relic", "pagerduty"],
  },
  {
    preset: "compute",
    defaults: runs(10, 50, LINE),
    estimate: "10 charts drawn at a time.",
    ids: ["grafana"],
  },
  {
    preset: "compute",
    defaults: { capacity: 20_000, latencyMs: 2, buffer: 5000 },
    estimate: `${SMALL_SERVER} passing on small records.`,
    ids: ["opentelemetry"],
  },
  {
    preset: "database",
    defaults: { capacity: 5000, latencyMs: 10, buffer: 1000 },
    estimate: `${SMALL_SERVER} taking in batches of records.`,
    ids: ["loki", "jaeger"],
  },
];

type Published = [
  basis: Source["basis"],
  says: string,
  url: string,
  defaults?: NodeOverrides,
];

const NODE: Published = ["limit", "Keeps 511 connections waiting.", "https://nodejs.org/api/net.html"];
const KAFKA: Published = ["test", "605 MB a second on three servers with 1 KB messages, so about 200,000 messages each.", "https://developer.confluent.io/learn/kafka-performance/"];

// What makers publish, read on their own pages in December 2026. Anything not
// found there stays an estimate.
const PUBLISHED: Record<string, Published> = {
  "reverse-proxy": ["limit", "Keeps 511 connections waiting on Linux.", "https://nginx.org/en/docs/http/ngx_http_core_module.html"],
  haproxy: ["test", "2 million requests a second on a 64-core machine.", "https://www.haproxy.com/blog/haproxy-forwards-over-2-million-http-requests-per-second-on-a-single-aws-arm-instance"],
  "aws-api-gateway": ["limit", "10,000 requests a second for each account and region, in bursts of up to 5,000.", "https://docs.aws.amazon.com/apigateway/latest/developerguide/limits.html", { rateLimit: 10_000, rateBurst: 5000 }],
  "aws-cloudfront": ["limit", "250,000 requests a second for each distribution.", "https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cloudfront-limits.html", { capacity: 250_000 }],
  "aws-lambda": ["limit", "1,000 running at once for each account and region. New accounts get less.", "https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html"],
  "gcp-cloud-run": ["limit", "80 requests at a time for each copy.", "https://docs.cloud.google.com/run/docs/about-concurrency"],
  "cloudflare-workers": ["limit", "No general limit on requests a second.", "https://developers.cloudflare.com/workers/platform/limits/"],
  "aws-step-functions": ["limit", "300 started a second in the largest regions, after a first 1,300.", "https://docs.aws.amazon.com/step-functions/latest/dg/service-quotas.html", { rateLimit: 300, rateBurst: 1300 }],
  nodejs: NODE,
  nestjs: NODE,
  "nextjs-server": NODE,
  spring: ["limit", "Tomcat has 200 threads, one for each request, and accepts 8,192 connections. The rest of those wait.", "https://tomcat.apache.org/tomcat-10.1-doc/config/http.html", { buffer: 7992, atOnce: 200 }],
  airflow: ["limit", "32 tasks at a time for each scheduler.", "https://airflow.apache.org/docs/apache-airflow/stable/configurations-ref.html"],
  postgresql: ["limit", "100 connections at a time, unless you change it.", "https://www.postgresql.org/docs/current/runtime-config-connection.html"],
  mariadb: ["limit", "151 connections at a time, unless you change it.", "https://mariadb.com/docs/server/server-management/variables-and-modes/server-system-variables", { atOnce: 151 }],
  ollama: ["limit", "One answer at a time on most computers, unless you change it, with 512 waiting.", "https://docs.ollama.com/faq"],
  dynamodb: ["limit", "40,000 read units a second for each table. We count one for each request.", "https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/ServiceQuotas.html"],
  cosmosdb: ["limit", "10,000 request units a second for each partition. We count one for each request.", "https://learn.microsoft.com/en-us/azure/cosmos-db/concepts-limits"],
  cassandra: ["limit", "32 reads at a time on each node.", "https://cassandra.apache.org/doc/latest/cassandra/managing/configuration/cass_yaml_file.html"],
  snowflake: ["limit", "8 queries at a time in each warehouse.", "https://docs.snowflake.com/en/sql-reference/parameters"],
  redshift: ["limit", "At most 50 queries at a time.", "https://docs.aws.amazon.com/redshift/latest/mgmt/amazon-redshift-limits.html"],
  redis: ["test", "72,000 to 180,000 requests a second in the examples it gives.", "https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/benchmarks/"],
  "upstash-redis": ["limit", "10,000 commands a second on the smallest fixed plan.", "https://upstash.com/docs/redis/overall/pricing"],
  kafka: KAFKA,
  "aws-msk": KAFKA,
  sqs: ["limit", "A nearly unlimited number of calls a second.", "https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html"],
  sns: ["limit", "30,000 messages a second in US East. Other regions start lower.", "https://docs.aws.amazon.com/general/latest/gr/sns.html", { rateLimit: 30_000 }],
  eventbridge: ["limit", "10,000 events sent a second in US East.", "https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-quota.html", { rateLimit: 10_000 }],
  kinesis: ["limit", "Each shard takes in 1,000 records a second and gives out 2,000. When you add copies, raise the rate limit too.", "https://docs.aws.amazon.com/streams/latest/dev/service-sizes-and-limits.html", { rateLimit: 1000 }],
  "azure-service-bus": ["limit", "1,000 credits a second on the Standard plan. We count one for each message.", "https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-throttling", { rateLimit: 1000 }],
  s3: ["limit", "At least 11,000 reads or 3,500 writes a second for each folder.", "https://docs.aws.amazon.com/AmazonS3/latest/userguide/optimizing-performance.html", { rateLimit: 11_000 }],
  gcs: ["limit", "About 5,000 reads or 1,000 writes a second for a new bucket. It grows with use.", "https://docs.cloud.google.com/storage/docs/request-rate", { rateLimit: 5000 }],
  auth0: ["limit", "25 sign-in requests a second on the Essentials and Professional plans.", "https://auth0.com/docs/troubleshoot/customer-support/operational-policies/rate-limit-policy/rate-limit-configurations", { rateLimit: 25 }],
  clerk: ["limit", "2,000 requests in 10 seconds to its server API.", "https://clerk.com/docs/guides/how-clerk-works/system-limits", { rateLimit: 200, rateBurst: 2000 }],
  cognito: ["limit", "120 sign-ins a second for each account and region.", "https://docs.aws.amazon.com/cognito/latest/developerguide/quotas.html", { rateLimit: 120 }],
  "firebase-auth": ["limit", "18,000 token exchanges a minute for each project.", "https://firebase.google.com/docs/auth/limits", { rateLimit: 300 }],
  workos: ["limit", "6,000 requests a minute for each key.", "https://workos.com/docs/reference/rate-limits", { rateLimit: 100 }],
  keycloak: ["test", "15 password sign-ins a second for each core.", "https://www.keycloak.org/high-availability/multi-cluster/concepts-memory-and-cpu-sizing"],
  openai: ["limit", "5,000 requests a minute on the Build plan.", "https://developers.openai.com/api/docs/guides/rate-limits", { rateLimit: 5000 / 60 }],
  anthropic: ["limit", "1,000 requests a minute for Claude Haiku 4.5 on the Start plan. Other models and plans allow more.", "https://platform.claude.com/docs/en/api/rate-limits", { rateLimit: 1000 / 60 }],
  qdrant: ["test", "1,261 searches a second over a million vectors on 8 cores.", "https://qdrant.tech/benchmarks/"],
  pinecone: ["limit", "100 searches a second for each namespace.", "https://docs.pinecone.io/reference/api/database-limits", { rateLimit: 100 }],
  stripe: ["limit", "100 requests a second in live mode.", "https://docs.stripe.com/rate-limits", { rateLimit: 100 }],
  twilio: ["limit", "100 messages a second from a short code. A normal US number sends 1.", "https://www.twilio.com/docs/messaging/guides/scaling-queueing-latency", { rateLimit: 100 }],
  sendgrid: ["limit", "10,000 requests a second to send mail.", "https://www.twilio.com/docs/sendgrid/for-developers/sending-email/v3-mail-send-faq", { rateLimit: 10_000 }],
  resend: ["limit", "10 requests a second for each team.", "https://resend.com/docs/api-reference/rate-limit", { rateLimit: 10 }],
  "push-notifications": ["limit", "600,000 messages a minute for each project, for Google's service.", "https://firebase.google.com/docs/cloud-messaging/throttling-and-quotas", { rateLimit: 10_000 }],
  slack: ["limit", "One message a second in each channel.", "https://docs.slack.dev/apis/web-api/rate-limits/", { rateLimit: 1 }],
  whatsapp: ["limit", "80 messages a second for each phone number.", "https://developers.facebook.com/docs/whatsapp/cloud-api/overview", { rateLimit: 80 }],
  github: ["limit", "5,000 requests an hour for each person.", "https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api", { rateLimit: 5000 / 3600, rateBurst: 5000 }],
  shopify: ["limit", "2 requests a second, after a first 40, on the standard plan.", "https://shopify.dev/docs/api/admin-rest/usage/rate-limits", { rateLimit: 2, rateBurst: 40 }],
  hubspot: ["limit", "100 requests in 10 seconds for a private app on the smaller plans.", "https://developers.hubspot.com/docs/developer-tooling/platform/usage-guidelines", { rateLimit: 10, rateBurst: 100 }],
  cloudwatch: ["limit", "500 calls a second to send metrics, for each account and region.", "https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/cloudwatch_limits.html", { rateLimit: 500 }],
  pagerduty: ["limit", "About 120 events a minute for each key.", "https://docs.pagerduty.com/developer/events-api-v2-overview", { rateLimit: 2 }],
};

// A number of checks in a row decide. The first one that sees a change comes half
// the time between two checks after it, on average.
const every = (seconds: number, toStop: number, toReturn: number): NodeOverrides => ({
  noticeS: (toStop - 0.5) * seconds,
  returnS: (toReturn - 0.5) * seconds,
});

const GOOGLE: Checks = [
  every(5, 2, 2),
  "These are the defaults of Google's load balancers: a check every 5 seconds, and two in a row decide.",
  "https://docs.cloud.google.com/load-balancing/docs/health-check-concepts",
];

type Checks = [defaults: NodeOverrides, says: string, url: string];

// What makers say about their checks, read in December 2026. The rest of the load
// balancers get Google's.
const CHECKED: Record<string, Checks> = {
  "aws-alb": [every(30, 2, 5), "AWS checks every 30 seconds. Two failed checks stop it, and five good ones bring it back.", "https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html"],
  haproxy: [every(2, 3, 2), "Once you turn checks on, HAProxy checks every 2 seconds. Three failed checks stop it, and two good ones bring it back.", "https://docs.haproxy.org/3.0/configuration.html#5.2-inter"],
  traefik: [every(30, 1, 1), "Once you turn checks on, Traefik checks every 30 seconds, and one check decides.", "https://doc.traefik.io/traefik/routing/services/#health-check"],
  caddy: [every(30, 1, 1), "Once you turn checks on, Caddy checks every 30 seconds, and one check decides.", "https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#active-health-checks"],
  // It tries again with a real request, so half of its 10 seconds on average.
  "reverse-proxy": [{ noticeS: 0, returnS: 5 }, "Nginx passes a refused request on to the next server right away, and leaves the one that refused it alone for 10 seconds.", "https://nginx.org/en/docs/http/ngx_http_upstream_module.html#max_fails"],
};

const profiles = new Map<string, Profile>();
for (const { ids, preset, defaults, estimate, single, alone } of KINDS) {
  for (const id of ids) {
    const published = PUBLISHED[id];
    const checks = preset === "loadBalancer" ? (CHECKED[id] ?? GOOGLE) : undefined;
    profiles.set(id, {
      preset,
      defaults: { ...defaults, ...published?.[3], ...checks?.[0] },
      estimate,
      single,
      alone,
      checks: checks && { says: checks[1], url: checks[2] },
      source: published && {
        basis: published[0],
        says: published[1],
        url: published[2],
      },
    });
  }
}

// What a component people add themselves behaves like.
const GENERIC: Record<NodeCategory, string> = {
  client: "client",
  networking: "api-gateway",
  compute: "api-server",
  database: "sql-database",
  cache: "cache",
  messaging: "queue",
  auth: "auth-service",
  storage: "object-storage",
  search: "search-engine",
  monitoring: "monitoring",
  ai: "model-server",
  integrations: "outside-api",
};

export const knownIds = [...profiles.keys()];
export const publishedIds = Object.keys(PUBLISHED);

export function profileFor(componentId: string, category: NodeCategory): Profile {
  return profiles.get(componentId) ?? profiles.get(GENERIC[category])!;
}

// More copies make it bigger, instead of a bigger machine or a higher limit.
// Run by someone else, with a limit for the account and no machines to choose.
const HOSTED = new Set(["dynamodb", "cosmosdb", "firestore", "bigquery"]);
export const isHosted = (componentId: string) => HOSTED.has(componentId);

export const addsCopies = (componentId: string, category: NodeCategory) => {
  const { preset, single } = profileFor(componentId, category);
  return preset === "compute" && !single;
};

// How a component behaves before anyone changes a setting. How much it holds at
// once follows the size it was given.
export function baseOf(
  componentId: string,
  category: NodeCategory,
  given: Pick<NodeOverrides, "capacity" | "latencyMs"> = {},
) {
  const node = { id: componentId, ...profileFor(componentId, category) };
  const { capacity, latencyMs } = given;
  const { atOnce } = resolveNode({ ...node, overrides: { capacity, latencyMs } });
  return { ...resolveNode(node), atOnce };
}
