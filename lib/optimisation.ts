type Edge = {
    to: number;
    capacity: number;
    reverse: number;
    cost: number;
}

type Graph = Edge[][]

type Parent = {
    node: number;
    edge: number;
}

type Objective =
    | "maximise_first_choice"
    | "maximise_top_two"
    | "maximise_top_three"
    | "minimise_average_rank"
    | "minimise_squared_rank";

function addEdge(
    graph: Graph,
    from: number,
    to: number,
    capacity: number,
    cost: number = 0
): void {
    const forward: Edge = {
        to: to,
        capacity: capacity,
        reverse: graph[to].length,
        cost: cost
    };

    const backward: Edge = {
        to: from,
        capacity: 0,
        reverse: graph[from].length,
        cost: -cost
    }

    graph[from].push(forward);
    graph[to].push(backward);
}

function bellmanFord(
    graph: Graph,
    source: number,
    sink: number
): (Parent | null)[] | null {
    const n = graph.length;

    const distance: number[] = Array(n).fill(Infinity);
    const parent: (Parent | null)[] = Array(n).fill(null);

    distance[source] = 0;

    for (let i = 0; i < n - 1; i++){
        let updated = false;

        for (let current = 0; current < n; current++){
            if (distance[current] === Infinity){
                continue;
            }

            for (let j = 0; j < graph[current].length; j++){
                const edge = graph[current][j];

                if (
                    edge.capacity > 0 &&
                    distance[current] + edge.cost < distance[edge.to]
                ) {
                    distance[edge.to] = distance[current] + edge.cost;

                    parent[edge.to] = {node: current, edge: j};

                    updated = true;
                }
            }
        }

        if (!updated){
            break;
        }
    }

    if (distance[sink] == Infinity){
        return null;
    }

    return parent;
}

function calculateCost(
    rank: number,
    objective: Objective
): number {
    switch (objective){
        case "maximise_first_choice":
            return rank === 0 ? 0 : 1;
        case "maximise_top_two":
            return rank < 2 ? 0 : 1;
        case "maximise_top_three":
            return rank < 3 ? 0 : 1;
        case "minimise_average_rank":
            return rank;
        case "minimise_squared_rank":
            return rank ** 2;
    }

}

function minCostMaxFlow(
    graph: Graph,
    source: number,
    sink: number
): { flow: number; cost: number }{
    let totalFlow = 0;
    let totalCost = 0;

    while (true){
        const parent = bellmanFord(graph, source, sink);

        // no more augmenting paths
        if (parent === null){
            break;
        }

        // find the bottleneck capacity
        let flow = Infinity;
        let current = sink;

        while (current !== source){
            const previous = parent[current]!;
            const edge = graph[previous.node][previous.edge];

            flow = Math.min(flow, edge.capacity);

            current = previous.node;
        }

        // update forward and reverse capacities
        current = sink;

        while (current !== source){
            const previous = parent[current]!;
            const edge = graph[previous.node][previous.edge];

            edge.capacity -= flow;
            graph[edge.to][edge.reverse].capacity += flow;

            totalCost += flow * edge.cost;

            current = previous.node;
        }

        totalFlow += flow;
    }

    return {
        flow: totalFlow,
        cost: totalCost,
    }
}

function allocate(
    choices: string[],
    capacities: number[],
    preferences: Record<string, number[]>,
    objective: Objective = "maximise_first_choice"
): Record<string, string> {
    const people = Object.keys(preferences);

    const p = people.length;
    const c = choices.length;

    const source = 0;
    const sink = p + c + 1;

    const graph: Graph = Array.from(
        {length: p + c + 2},
        () => []
    )

    // source -> participants
    for (let i = 0; i < p; i++){
        addEdge(graph, source, i+1, 1);
    }

    // participants -> ranked activities
    for (let i = 0; i < p; i++){
        const ranked = preferences[people[i]];

        for (let j = 0; j < ranked.length; j++){
            const choice = ranked[j];
            const cost = calculateCost(j, objective);

            addEdge(graph, i+1, p+1+choice, 1, cost);
        }
    }

    // activities -> sink
    for (let i = 0; i < c; i++){
        addEdge(graph, p+1+i, sink, capacities[i]);
    }

    const { flow: totalFlow, cost: totalCost } = minCostMaxFlow(graph, source, sink)

    if (totalFlow < p){
        throw new Error("No feasible allocation exists");
    }

    const allocations: Record<string, string> = {}
    for (let i = 0; i < p; i++){
        for (const edge of graph[i+1]){
            if (
                edge.to >= p + 1 &&
                edge.to < sink &&
                edge.capacity === 0
            ){
                const choiceIndex = edge.to - p - 1;

                allocations[people[i]] = choices[choiceIndex];
                break;
            }
        }
    }

    return allocations
}

const choices = ["football", "tennis", "chess"];
const capacities = [1, 1, 1];

const preferences = {
    alice: [0, 1],
    bob: [0, 2],
    charlie: [2, 0]
};

const result = allocate(
    choices,
    capacities,
    preferences,
    "minimise_average_rank"
);

console.log(result);