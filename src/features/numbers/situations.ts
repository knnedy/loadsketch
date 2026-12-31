export interface Situation {
  id: string;
  title: string;
  // The design, in the order requests go through it.
  parts: { id: string; name: string; hurt?: boolean }[];
  // What is wrong, and from when to when.
  wrong: string;
  from: number;
  until: number;
  says: string;
}

// The same designs as in the tests, in words.
export const SITUATIONS: Situation[] = [
  {
    id: "spike",
    title: "Traffic triples",
    parts: [{ id: "client", name: "Client" }, { id: "api-server", name: "API server", hurt: true }],
    wrong: "3× the traffic",
    from: 60,
    until: 160,
    says: "The server can answer 200 requests a second. When 300 arrive, a third of them gets no answer.",
  },
  {
    id: "server",
    title: "A server goes down",
    parts: [{ id: "client", name: "Client" }, { id: "load-balancer", name: "Load balancer" }, { id: "api-server", name: "2 servers", hurt: true }],
    wrong: "One server is down",
    from: 60,
    until: 160,
    says: "Half of the requests fail until the load balancer notices. Then the other server gets them all, which is more than the 150 a second it can do.",
  },
  {
    id: "slow",
    title: "The database gets slow",
    parts: [{ id: "client", name: "Client" }, { id: "api-server", name: "API server" }, { id: "postgresql", name: "PostgreSQL", hurt: true }],
    wrong: "The database is 5 times slower",
    from: 60,
    until: 160,
    says: "It can do 80 requests a second instead of 400, and 200 arrive. The server in front fills up with requests that wait.",
  },
  {
    id: "cache",
    title: "The cache fails",
    parts: [{ id: "client", name: "Client" }, { id: "api-server", name: "API server" }, { id: "redis", name: "Redis", hurt: true }, { id: "postgresql", name: "PostgreSQL" }],
    wrong: "The cache is down",
    from: 60,
    until: 120,
    says: "Everything goes to the database, which can do 100 a second. The cache comes back empty, so it takes a while until all is well again.",
  },
];
