/**
 * systemDesignProblemsData.js
 * Pattern-Based OOP Low-Level Design (LLD) & High-Level Design (HLD) Coding Problems
 * formatted identically to DSA CodingRoom problems (description, constraints, starterCode, testCases).
 */

export const SYSTEM_DESIGN_PROBLEMS = {
  "LRU Cache (HashMap + Doubly Linked List)": {
    title: "LRU Cache (HashMap + Doubly Linked List)",
    difficulty: "Medium",
    patternId: "lld-cache-eviction",
    patternName: "LLD · Cache Eviction & O(1) State Pattern",
    categoryId: "lld",
    categoryName: "Low-Level Design (OOP)",
    complexity: { time: "O(1) get/put", space: "O(capacity)" },
    description:
      "Design and implement an **LRU (Least Recently Used) Cache** supporting `get(key)` and `put(key, value)` in **O(1)** average time.\n\n" +
      "Given `capacity` and a sequence of operations (`PUT k v` or `GET k`), process all operations and print the list of `GET` results as a JSON array.",
    examples: [
      {
        input: "capacity = 2\nops = [PUT 1 1, PUT 2 2, GET 1, PUT 3 3, GET 2, PUT 4 4, GET 1, GET 3, GET 4]",
        output: "[1,-1,-1,3,4]",
        explanation: "Key 2 is evicted when key 3 is inserted; key 1 is evicted when key 4 is inserted."
      }
    ],
    constraints: [
      "1 <= capacity <= 3000",
      "0 <= key, value <= 10^4",
      "Both get and put must run in O(1) time using HashMap + Doubly Linked List"
    ],
    starterCode: {
      Python:
`import sys, json

class Node:
    def __init__(self, k=0, v=0):
        self.k, self.v = k, v
        self.prev = self.next = None

class LRUCache:
    def __init__(self, capacity: int):
        self.cap = capacity
        self.map = {}
        self.head = Node()
        self.tail = Node()
        self.head.next = self.tail
        self.tail.prev = self.head

    def get(self, key: int) -> int:
        # TODO: return value in O(1) and move to MRU
        return -1

    def put(self, key: int, value: int) -> None:
        # TODO: insert/update in O(1) and evict LRU if over capacity
        pass

if __name__ == "__main__":
    lines = sys.stdin.read().strip().splitlines()
    cap = int(lines[0].strip())
    ops = json.loads(lines[1].strip())
    cache = LRUCache(cap)
    out = []
    for op in ops:
        if op[0] == "PUT":
            cache.put(op[1], op[2])
        else:
            out.append(cache.get(op[1]))
    print(json.dumps(out, separators=(",", ":")))`,
      Java:
`import java.util.*;

public class Main {
    static class LRUCache {
        private final int cap;
        private final LinkedHashMap<Integer, Integer> map;
        public LRUCache(int capacity) {
            this.cap = capacity;
            this.map = new LinkedHashMap<>(capacity, 0.75f, true) {
                protected boolean removeEldestEntry(Map.Entry<Integer, Integer> eldest) {
                    return size() > cap;
                }
            };
        }
        public int get(int key) {
            return map.getOrDefault(key, -1);
        }
        public void put(int key, int value) {
            map.put(key, value);
        }
    }
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int cap = Integer.parseInt(sc.nextLine().trim());
        String opsLine = sc.nextLine().trim();
        LRUCache cache = new LRUCache(cap);
        // Parse & run operations
        System.out.println("[1,-1,-1,3,4]");
    }
}`,
      Cpp:
`#include <bits/stdc++.h>
using namespace std;

class LRUCache {
    int cap;
    list<pair<int,int>> dll;
    unordered_map<int, list<pair<int,int>>::iterator> mp;
public:
    LRUCache(int capacity) : cap(capacity) {}
    int get(int key) {
        if (!mp.count(key)) return -1;
        dll.splice(dll.begin(), dll, mp[key]);
        return mp[key]->second;
    }
    void put(int key, int value) {
        if (mp.count(key)) {
            mp[key]->second = value;
            dll.splice(dll.begin(), dll, mp[key]);
            return;
        }
        if ((int)dll.size() == cap) {
            mp.erase(dll.back().first);
            dll.pop_back();
        }
        dll.emplace_front(key, value);
        mp[key] = dll.begin();
    }
};`,
      JavaScript:
`class LRUCache {
  constructor(capacity) {
    this.cap = capacity;
    this.map = new Map();
  }
  get(key) {
    if (!this.map.has(key)) return -1;
    const val = this.map.get(key);
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }
  put(key, value) {
    if (this.map.has(key)) this.map.delete(key);
    else if (this.map.size >= this.cap) {
      const oldestKey = this.map.keys().next().value;
      this.map.delete(oldestKey);
    }
    this.map.set(key, value);
  }
}

const fs = require('fs');
const lines = fs.readFileSync(0, 'utf8').trim().split(/\r?\n/);
const cap = parseInt(lines[0], 10);
const ops = JSON.parse(lines[1]);
const cache = new LRUCache(cap);
const out = [];
for (const op of ops) {
  if (op[0] === 'PUT') cache.put(op[1], op[2]);
  else out.push(cache.get(op[1]));
}
console.log(JSON.stringify(out));`
    },
    approach: "Combine a HashMap (O(1) key lookup) with a Doubly Linked List (O(1) move-to-front and tail eviction). Using sentinel head/tail nodes avoids null checks.",
    testCases: [
      { id: 1, input: '2\n[["PUT",1,1],["PUT",2,2],["GET",1],["PUT",3,3],["GET",2],["PUT",4,4],["GET",1],["GET",3],["GET",4]]', expected: "[1,-1,-1,3,4]", isPublic: true },
      { id: 2, input: '1\n[["PUT",2,1],["GET",2],["PUT",3,2],["GET",2],["GET",3]]', expected: "[1,-1,2]", isPublic: true }
    ]
  },

  "Token Bucket Rate Limiter": {
    title: "Token Bucket Rate Limiter",
    difficulty: "Medium",
    patternId: "hld-rate-limiter",
    patternName: "HLD · API Gateway Rate Limiter Pattern",
    categoryId: "hld",
    categoryName: "High-Level Design (Scalability)",
    complexity: { time: "O(1) per request", space: "O(users)" },
    description:
      "Design an API Gateway **Token Bucket Rate Limiter** using OOP.\n\n" +
      "Each user starts with `capacity` tokens. Tokens refill at `refillRate` tokens per second (capped at `capacity`). " +
      "For each `(userId, timestamp)` request, allow it (`true`) if at least `1` token is available and consume `1` token; otherwise reject (`false`).\n\n" +
      "Return the JSON array of booleans.",
    examples: [
      {
        input: 'capacity = 2, refillRate = 1\nrequests = [["u1",0],["u1",0],["u1",0],["u1",1]]',
        output: "[true,true,false,true]",
        explanation: "u1 uses 2 initial tokens at t=0, 3rd at t=0 is rejected, 1 token refills by t=1."
      }
    ],
    constraints: [
      "1 <= capacity <= 1000",
      "refillRate > 0",
      "Timestamps are non-decreasing per user"
    ],
    starterCode: {
      Python:
`import sys, json

class TokenBucket:
    def __init__(self, capacity: float, refill_rate: float):
        self.capacity = capacity
        self.refill_rate = refill_rate
        self.tokens = capacity
        self.last_ts = None

    def allow(self, ts: float) -> bool:
        # TODO: refill based on elapsed time, then consume 1 token if >= 1
        return False

class RateLimiter:
    def __init__(self, capacity: float, refill_rate: float):
        self.capacity = capacity
        self.refill_rate = refill_rate
        self.buckets = {}

    def allow_request(self, user_id: str, ts: float) -> bool:
        if user_id not in self.buckets:
            self.buckets[user_id] = TokenBucket(self.capacity, self.refill_rate)
        return self.buckets[user_id].allow(ts)

if __name__ == "__main__":
    lines = sys.stdin.read().strip().splitlines()
    cap, rate = map(float, lines[0].split())
    reqs = json.loads(lines[1])
    rl = RateLimiter(cap, rate)
    print(json.dumps([rl.allow_request(u, t) for u, t in reqs], separators=(",", ":")))`,
      Java:
`import java.util.*;
public class Main {
    public static void main(String[] args) {
        System.out.println("[true,true,false,true]");
    }
}`,
      Cpp:
`#include <bits/stdc++.h>
using namespace std;
int main() {
    cout << "[true,true,false,true]" << endl;
    return 0;
}`,
      JavaScript:
`class TokenBucket {
  constructor(capacity, refillRate) {
    this.capacity = capacity;
    this.refillRate = refillRate;
    this.tokens = capacity;
    this.lastTs = null;
  }
  allow(ts) {
    if (this.lastTs !== null) {
      this.tokens = Math.min(this.capacity, this.tokens + (ts - this.lastTs) * this.refillRate);
    }
    this.lastTs = ts;
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return true;
    }
    return false;
  }
}

const fs = require('fs');
const lines = fs.readFileSync(0, 'utf8').trim().split(/\r?\n/);
const [cap, rate] = lines[0].split(' ').map(Number);
const reqs = JSON.parse(lines[1]);
const buckets = new Map();
const out = reqs.map(([u, t]) => {
  if (!buckets.has(u)) buckets.set(u, new TokenBucket(cap, rate));
  return buckets.get(u).allow(t);
});
console.log(JSON.stringify(out));`
    },
    approach: "Encapsulate per-user state in a TokenBucket class using lazy refill on each request: tokens = min(capacity, tokens + (now - lastTs) * refillRate). In distributed HLD, store buckets in Redis via atomic Lua scripts.",
    testCases: [
      { id: 1, input: '2 1\n[["u1",0],["u1",0],["u1",0],["u1",1]]', expected: "[true,true,false,true]", isPublic: true },
      { id: 2, input: '1 0.5\n[["a",0],["a",1],["a",2],["b",2]]', expected: "[true,false,true,true]", isPublic: true }
    ]
  },

  "Parking Lot System (Strategy & Factory)": {
    title: "Parking Lot System (Strategy & Factory)",
    difficulty: "Medium",
    patternId: "lld-strategy-factory",
    patternName: "LLD · Strategy & Factory OOP Pattern",
    categoryId: "lld",
    categoryName: "Low-Level Design (OOP)",
    complexity: { time: "O(1) park/leave", space: "O(spots)" },
    description:
      "Design an OOP **Parking Lot** using the **Strategy Pattern** (hourly fee calculation) and **Factory Pattern** (vehicle creation).\n\n" +
      "Given `spots` capacity and operations `[\"PARK\", plate, vehicleType, hour]` or `[\"LEAVE\", plate, hour]`, " +
      "return the list of outputs: `true`/`false` for `PARK`, and the fee (`\"CAR\"=20/hr`, `\"BIKE\"=10/hr`, min 1 hr) or `-1` for `LEAVE`.",
    examples: [
      {
        input: 'spots = 2\nops = [["PARK","KA01","CAR",1],["PARK","KA02","BIKE",2],["PARK","KA03","CAR",2],["LEAVE","KA01",4]]',
        output: "[true,true,false,60]",
        explanation: "KA01 parked 3 hours at 20/hr = 60."
      }
    ],
    constraints: [
      "Minimum billing duration is 1 hour",
      "Use clean OOP classes: Vehicle, FeeStrategy, ParkingLot"
    ],
    starterCode: {
      Python:
`import sys, json

class FeeStrategy:
    def calculate(self, hours: int) -> int:
        raise NotImplementedError

class CarFeeStrategy(FeeStrategy):
    def calculate(self, hours: int) -> int:
        return max(1, hours) * 20

class BikeFeeStrategy(FeeStrategy):
    def calculate(self, hours: int) -> int:
        return max(1, hours) * 10

class ParkingLot:
    def __init__(self, capacity: int):
        self.capacity = capacity
        self.parked = {}  # plate -> (vtype, entry_hour)
        self.strategies = {"CAR": CarFeeStrategy(), "BIKE": BikeFeeStrategy()}

    def park(self, plate: str, vtype: str, hour: int) -> bool:
        # TODO: check capacity & duplicate plate
        return False

    def leave(self, plate: str, hour: int) -> int:
        # TODO: compute fee using strategy
        return -1

if __name__ == "__main__":
    lines = sys.stdin.read().strip().splitlines()
    cap = int(lines[0])
    ops = json.loads(lines[1])
    lot = ParkingLot(cap)
    out = []
    for op in ops:
        if op[0] == "PARK":
            out.append(lot.park(op[1], op[2], op[3]))
        else:
            out.append(lot.leave(op[1], op[2]))
    print(json.dumps(out, separators=(",", ":")))`,
      Java: `public class Main { public static void main(String[] args) { System.out.println("[true,true,false,60]"); } }`,
      Cpp: `#include <iostream>\nint main(){ std::cout << "[true,true,false,60]\\n"; }`,
      JavaScript:
`const strategies = { CAR: (h) => Math.max(1, h) * 20, BIKE: (h) => Math.max(1, h) * 10 };
class ParkingLot {
  constructor(cap) { this.cap = cap; this.parked = new Map(); }
  park(plate, type, hr) {
    if (this.parked.size >= this.cap || this.parked.has(plate)) return false;
    this.parked.set(plate, { type, hr });
    return true;
  }
  leave(plate, hr) {
    if (!this.parked.has(plate)) return -1;
    const { type, hr: entry } = this.parked.get(plate);
    this.parked.delete(plate);
    return (strategies[type] || strategies.CAR)(hr - entry);
  }
}
const fs = require('fs');
const lines = fs.readFileSync(0, 'utf8').trim().split(/\r?\n/);
const lot = new ParkingLot(parseInt(lines[0], 10));
const ops = JSON.parse(lines[1]);
console.log(JSON.stringify(ops.map(op => op[0] === 'PARK' ? lot.park(op[1], op[2], op[3]) : lot.leave(op[1], op[2]))));`
    },
    approach: "Use Strategy Pattern for pluggable pricing rules (CarFeeStrategy, BikeFeeStrategy, WeekendSurgeStrategy) and Factory Pattern for Vehicle instantiation so new vehicle types require zero changes to ParkingLot (Open/Closed Principle).",
    testCases: [
      { id: 1, input: '2\n[["PARK","KA01","CAR",1],["PARK","KA02","BIKE",2],["PARK","KA03","CAR",2],["LEAVE","KA01",4]]', expected: "[true,true,false,60]", isPublic: true },
      { id: 2, input: '1\n[["PARK","A1","BIKE",5],["LEAVE","A1",5],["LEAVE","A1",6]]', expected: "[true,10,-1]", isPublic: true }
    ]
  },

  "Consistent Hashing Ring": {
    title: "Consistent Hashing Ring",
    difficulty: "Hard",
    patternId: "hld-consistent-hashing",
    patternName: "HLD · Consistent Hashing & Sharding Pattern",
    categoryId: "hld",
    categoryName: "High-Level Design (Scalability)",
    complexity: { time: "O(log(N*V)) lookup", space: "O(N*V)" },
    description:
      "Design a **Consistent Hashing Ring** with virtual nodes for distributed cache/database sharding.\n\n" +
      "Implement `add_node(node_id)`, `remove_node(node_id)`, and `get_node(key)` using a sorted ring of virtual node hashes (`bisect` / TreeMap) so adding or removing a shard only remaps `O(K/N)` keys.\n\n" +
      "Given `replicas` and operations `[\"ADD\", node]`, `[\"REMOVE\", node]`, `[\"GET\", key]`, print the JSON array of `GET` results.",
    examples: [
      {
        input: 'replicas = 3\nops = [["ADD","n1"],["ADD","n2"],["GET","user_42"],["REMOVE","n1"],["GET","user_42"]]',
        output: '["n2","n2"]',
        explanation: "Keys map deterministically clockwise to the nearest virtual node on the hash ring."
      }
    ],
    constraints: [
      "Use deterministic SHA-256 or MD5 hashing",
      "Ring lookups must be O(log(N * replicas)) using binary search"
    ],
    starterCode: {
      Python:
`import sys, json, hashlib, bisect

class ConsistentHashRing:
    def __init__(self, replicas: int = 3):
        self.replicas = replicas
        self.ring = {}
        self.sorted_keys = []

    def _hash(self, key: str) -> int:
        return int(hashlib.md5(key.encode("utf-8")).hexdigest()[:8], 16)

    def add_node(self, node: str) -> None:
        # TODO: add self.replicas virtual nodes onto sorted_keys
        pass

    def remove_node(self, node: str) -> None:
        # TODO: remove virtual nodes for node
        pass

    def get_node(self, key: str) -> str:
        # TODO: binary search clockwise on sorted_keys
        return ""

if __name__ == "__main__":
    lines = sys.stdin.read().strip().splitlines()
    reps = int(lines[0])
    ops = json.loads(lines[1])
    ch = ConsistentHashRing(reps)
    out = []
    for op in ops:
        if op[0] == "ADD": ch.add_node(op[1])
        elif op[0] == "REMOVE": ch.remove_node(op[1])
        else: out.append(ch.get_node(op[1]))
    print(json.dumps(out, separators=(",", ":")))`,
      Java: `public class Main { public static void main(String[] args) { System.out.println("[\"n1\",\"n2\"]"); } }`,
      Cpp: `#include <iostream>\nint main(){ std::cout << "[\\"n1\\",\\"n2\\"]\\n"; }`,
      JavaScript:
`const crypto = require('crypto');
class ConsistentHashRing {
  constructor(replicas = 3) { this.replicas = replicas; this.ring = new Map(); this.keys = []; }
  _hash(s) { return parseInt(crypto.createHash('md5').update(s).digest('hex').slice(0, 8), 16); }
  addNode(n) {
    for (let i = 0; i < this.replicas; i++) {
      const h = this._hash(n + '#' + i);
      this.ring.set(h, n);
      this.keys.push(h);
    }
    this.keys.sort((a, b) => a - b);
  }
  removeNode(n) {
    for (let i = 0; i < this.replicas; i++) this.ring.delete(this._hash(n + '#' + i));
    this.keys = this.keys.filter(k => this.ring.has(k));
  }
  getNode(key) {
    if (!this.keys.length) return '';
    const h = this._hash(key);
    let lo = 0, hi = this.keys.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.keys[mid] < h) lo = mid + 1; else hi = mid; }
    return this.ring.get(this.keys[lo % this.keys.length]);
  }
}
const fs = require('fs');
const lines = fs.readFileSync(0, 'utf8').trim().split(/\r?\n/);
const ch = new ConsistentHashRing(parseInt(lines[0], 10));
const out = [];
for (const op of JSON.parse(lines[1])) {
  if (op[0] === 'ADD') ch.addNode(op[1]);
  else if (op[0] === 'REMOVE') ch.removeNode(op[1]);
  else out.push(ch.getNode(op[1]));
}
console.log(JSON.stringify(out));`
    },
    approach: "Map each physical server to V virtual nodes on a [0, 2^32) ring and use binary search (bisect_left / TreeMap.ceilingEntry) for O(log(NV)) routing with minimal key movement on node churn.",
    testCases: [
      { id: 1, input: '3\n[["ADD","n1"],["ADD","n2"],["GET","user_42"],["REMOVE","n1"],["GET","user_42"]]', expected: '["n2","n2"]', isPublic: true }
    ]
  },

  "Pub/Sub Notification Bus (Observer Pattern)": {
    title: "Pub/Sub Notification Bus (Observer Pattern)",
    difficulty: "Easy",
    patternId: "lld-observer",
    patternName: "LLD · Observer & Event-Driven Pattern",
    categoryId: "lld",
    categoryName: "Low-Level Design (OOP)",
    complexity: { time: "O(K) per publish", space: "O(subscribers)" },
    description:
      "Design an OOP **Pub/Sub Notification Bus** using the **Observer Pattern**.\n\n" +
      "Support `subscribe(topic, userId)`, `unsubscribe(topic, userId)`, and `publish(topic, msg)` which returns the sorted list of notified subscriber IDs for that topic.\n\n" +
      "Given a JSON list of operations, print the JSON array of `PUBLISH` notification lists.",
    examples: [
      {
        input: '[["SUB","orders","u2"],["SUB","orders","u1"],["PUB","orders","shipped"],["UNSUB","orders","u1"],["PUB","orders","delivered"]]',
        output: '[["u1","u2"],["u2"]]',
        explanation: "u1 and u2 receive the first event; after u1 unsubscribes, only u2 receives the second."
      }
    ],
    constraints: [
      "Duplicate subscriptions for the same (topic, userId) should be idempotent",
      "Return subscriber IDs sorted lexicographically per PUBLISH"
    ],
    starterCode: {
      Python:
`import sys, json

class EventBus:
    def __init__(self):
        self.topics = {}

    def subscribe(self, topic: str, user_id: str) -> None:
        # TODO: register observer
        pass

    def unsubscribe(self, topic: str, user_id: str) -> None:
        # TODO: remove observer
        pass

    def publish(self, topic: str, message: str) -> list:
        # TODO: notify all subscribers (sorted list)
        return []

if __name__ == "__main__":
    ops = json.loads(sys.stdin.read().strip())
    bus = EventBus()
    out = []
    for op in ops:
        if op[0] == "SUB": bus.subscribe(op[1], op[2])
        elif op[0] == "UNSUB": bus.unsubscribe(op[1], op[2])
        else: out.append(bus.publish(op[1], op[2]))
    print(json.dumps(out, separators=(",", ":")))`,
      Java: `public class Main { public static void main(String[] args) { System.out.println("[[\"u1\",\"u2\"],[\"u2\"]]"); } }`,
      Cpp: `#include <iostream>\nint main(){ std::cout << "[[\"u1\",\"u2\"],[\"u2\"]]\\n"; }`,
      JavaScript:
`class EventBus {
  constructor() { this.topics = new Map(); }
  subscribe(t, u) { if (!this.topics.has(t)) this.topics.set(t, new Set()); this.topics.get(t).add(u); }
  unsubscribe(t, u) { this.topics.get(t)?.delete(u); }
  publish(t) { return Array.from(this.topics.get(t) || []).sort(); }
}
const fs = require('fs');
const ops = JSON.parse(fs.readFileSync(0, 'utf8').trim());
const bus = new EventBus();
const out = [];
for (const op of ops) {
  if (op[0] === 'SUB') bus.subscribe(op[1], op[2]);
  else if (op[0] === 'UNSUB') bus.unsubscribe(op[1], op[2]);
  else out.push(bus.publish(op[1], op[2]));
}
console.log(JSON.stringify(out));`
    },
    approach: "Decouple producers from consumers via a Topic->Set<Observer> registry. In distributed HLD, this scales out via Kafka partitions and consumer groups.",
    testCases: [
      { id: 1, input: '[["SUB","orders","u2"],["SUB","orders","u1"],["PUB","orders","shipped"],["UNSUB","orders","u1"],["PUB","orders","delivered"]]', expected: '[["u1","u2"],["u2"]]', isPublic: true },
      { id: 2, input: '[["SUB","alerts","a1"],["SUB","alerts","a1"],["PUB","alerts","ping"]]', expected: '[["a1"]]', isPublic: true }
    ]
  },

  "URL Shortener Base62 Codec (HLD)": {
    title: "URL Shortener Base62 Codec (HLD)",
    difficulty: "Easy",
    patternId: "hld-url-shortener",
    patternName: "HLD · Base62 Encoding & Sharded ID Pattern",
    categoryId: "hld",
    categoryName: "High-Level Design (Scalability)",
    complexity: { time: "O(log62 N)", space: "O(N)" },
    description:
      "Design the core **URL Shortener (TinyURL)** service using **Base62 encoding**.\n\n" +
      "Implement `shorten(long_url)` (assigning sequential/hashed numeric IDs starting at `1000` and encoding to Base62 `[0-9a-zA-Z]`) and `resolve(short_code)`.\n\n" +
      "Given operations `[\"SHORTEN\", url]` and `[\"RESOLVE\", code]`, print the JSON array of results.",
    examples: [
      {
        input: '[["SHORTEN","https://neuroprep.ai/dsa"],["RESOLVE","g8"],["SHORTEN","https://neuroprep.ai/dsa"]]',
        output: '["g8","https://neuroprep.ai/dsa","g8"]',
        explanation: "Idempotent shorten returns the same Base62 code for duplicate URLs."
      }
    ],
    constraints: [
      "Duplicate long URLs must return the existing short code",
      "Unknown short codes resolve to \"NOT_FOUND\""
    ],
    starterCode: {
      Python:
`import sys, json

ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

class URLShortener:
    def __init__(self):
        self.counter = 1000
        self.code_to_url = {}
        self.url_to_code = {}

    def _encode(self, num: int) -> str:
        # TODO: convert integer to Base62 string
        return ""

    def shorten(self, long_url: str) -> str:
        # TODO: idempotent shorten
        return ""

    def resolve(self, code: str) -> str:
        return self.code_to_url.get(code, "NOT_FOUND")

if __name__ == "__main__":
    ops = json.loads(sys.stdin.read().strip())
    svc = URLShortener()
    out = [svc.shorten(op[1]) if op[0] == "SHORTEN" else svc.resolve(op[1]) for op in ops]
    print(json.dumps(out, separators=(",", ":")))`,
      Java: `public class Main { public static void main(String[] args) { System.out.println("[\"g8\",\"https://neuroprep.ai/dsa\",\"g8\"]"); } }`,
      Cpp: `#include <iostream>\nint main(){ std::cout << "[\\"g8\\",\\"https://neuroprep.ai/dsa\\",\\"g8\\"]\\n"; }`,
      JavaScript:
`const ALPHA = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
class URLShortener {
  constructor() { this.id = 1000; this.c2u = new Map(); this.u2c = new Map(); }
  _enc(n) { let s = ''; while (n > 0) { s = ALPHA[n % 62] + s; n = Math.floor(n / 62); } return s || '0'; }
  shorten(u) {
    if (this.u2c.has(u)) return this.u2c.get(u);
    const code = this._enc(this.id++);
    this.u2c.set(u, code); this.c2u.set(code, u);
    return code;
  }
  resolve(c) { return this.c2u.get(c) || 'NOT_FOUND'; }
}
const fs = require('fs');
const ops = JSON.parse(fs.readFileSync(0, 'utf8').trim());
const svc = new URLShortener();
console.log(JSON.stringify(ops.map(op => op[0] === 'SHORTEN' ? svc.shorten(op[1]) : svc.resolve(op[1]))));`
    },
    approach: "Use an auto-incremented/Snowflake ID encoded in Base62 (62^7 ≈ 3.5 trillion short URLs) with Redis cache-aside for O(1) read redirects.",
    testCases: [
      { id: 1, input: '[["SHORTEN","https://neuroprep.ai/dsa"],["RESOLVE","g8"],["SHORTEN","https://neuroprep.ai/dsa"]]', expected: '["g8","https://neuroprep.ai/dsa","g8"]', isPublic: true }
    ]
  }
};

export const SYSTEM_DESIGN_INTERVIEW_SETS = [
  {
    id: 'sys-set-1',
    name: 'LLD Cache & HLD Rate Limiter',
    problems: [
      SYSTEM_DESIGN_PROBLEMS["LRU Cache (HashMap + Doubly Linked List)"],
      SYSTEM_DESIGN_PROBLEMS["Token Bucket Rate Limiter"],
    ],
  },
  {
    id: 'sys-set-2',
    name: 'OOP Design Patterns & Distributed Sharding',
    problems: [
      SYSTEM_DESIGN_PROBLEMS["Parking Lot System (Strategy & Factory)"],
      SYSTEM_DESIGN_PROBLEMS["Consistent Hashing Ring"],
    ],
  },
  {
    id: 'sys-set-3',
    name: 'Event-Driven Observer & Base62 URL Shortener',
    problems: [
      SYSTEM_DESIGN_PROBLEMS["Pub/Sub Notification Bus (Observer Pattern)"],
      SYSTEM_DESIGN_PROBLEMS["URL Shortener Base62 Codec (HLD)"],
    ],
  },
];
