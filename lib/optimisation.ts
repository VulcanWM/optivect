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

const objectives = [
    "maximise_first_choice",
    "maximise_top_two",
    "maximise_top_three",
    "minimise_average_rank",
    "minimise_squared_rank"
] as const;
export type Objective = typeof objectives[number];

export type AllocationStatistics = {
    totalParticipants: number;
    firstChoices: number;
    topTwoChoices: number;
    topThreeChoices: number;
    averageRank: number;
    worstRank: number;
    rankDistribution: number[];
}

export type AllocationResult = {
    allocations: Record<string, string>;
    objective: Objective;
    totalCost: number;
    statistics: AllocationStatistics;
}

/** @internal */
export function addEdge(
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

/** @internal */
export function bellmanFord(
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

/** @internal */
export function calculateCost(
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

/** @internal */
export function minCostMaxFlow(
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

/** @internal */
export function calculateStatistics(
    choices: string[],
    preferences: Record<string, number[]>,
    allocations: Record<string, string>
): AllocationStatistics {
    const people = Object.keys(preferences);
    const totalParticipants = people.length;

    let firstChoices = 0;
    let topTwoChoices = 0;
    let topThreeChoices = 0;
    let totalRank = 0;
    let worstRank = 0;

    const rankDistribution: number[] = Array(choices.length).fill(0);

    for (const person of people){
        const activity = allocations[person];
        const choiceIndex = choices.indexOf(activity);

        const rank = preferences[person].indexOf(choiceIndex) + 1;

        if (rank === 1) firstChoices += 1;
        if (rank <= 2) topTwoChoices += 1;
        if (rank <= 3) topThreeChoices += 1;

        totalRank += rank;
        worstRank = Math.max(worstRank, rank);

        rankDistribution[rank - 1]++;
    }

    return {
        totalParticipants,
        firstChoices,
        topTwoChoices,
        topThreeChoices,
        averageRank: totalParticipants > 0
            ? totalRank / totalParticipants
            : 0,
        worstRank,
        rankDistribution
    }
}

export class InvalidAllocationInputError extends TypeError {
    constructor(detail: string) {
        super("Invalid allocation input: " + detail);
        this.name = "InvalidAllocationInputError";
    }
}

export class InfeasibleAllocationError extends Error {
    constructor() {
        super("No feasible allocation exists");
        this.name = "InfeasibleAllocationError";
    }
}

export class AllocationInvariantError extends Error {
    constructor(detail: string) {
        super("Allocation consistency check failed: " + detail);
        this.name = "AllocationInvariantError";
    }
}

function validateInputs(
    choices: string[],
    capacities: number[],
    preferences: Record<string, number[]>,
    objective: Objective
): string[] {
    if (!objectives.includes(objective)) {
        throw new InvalidAllocationInputError("unknown objective. Expected one of " + objectives.join(", "));
    }
    if (!Array.isArray(choices) || !Array.isArray(capacities)) {
        throw new InvalidAllocationInputError("choices and capacities must be arrays");
    }
    if (choices.length !== capacities.length) {
        throw new InvalidAllocationInputError("provide exactly one capacity per activity");
    }
    const seen = new Set<string>();
    for (let i = 0; i < choices.length; i++) {
        const name = choices[i];
        if (typeof name !== "string" || !name.trim()) {
            throw new InvalidAllocationInputError(`choices[${i}] must be a non-blank activity name`);
        }
        if (seen.has(name)) {
            throw new InvalidAllocationInputError(`duplicate activity name at choices[${i}]`);
        }
        seen.add(name);
        if (!Number.isSafeInteger(capacities[i]) || capacities[i] < 0) {
            throw new InvalidAllocationInputError(`capacities[${i}] must be a non-negative safe integer`);
        }
    }

    if (preferences === null || typeof preferences !== "object" ||
        (Object.getPrototypeOf(preferences) !== Object.prototype &&
         Object.getPrototypeOf(preferences) !== null)) {
        throw new InvalidAllocationInputError("preferences must be a plain record of participant rankings");
    }
    const people = Object.keys(preferences);
    if (Reflect.ownKeys(preferences).length !== people.length) {
        throw new InvalidAllocationInputError("participant IDs must be enumerable string keys");
    }
    for (const person of people) {
        const ranked = preferences[person];
        if (!Array.isArray(ranked)) {
            throw new InvalidAllocationInputError(`preferences for ${JSON.stringify(person)} must be an array`);
        }
        const rankedIds = new Set<number>();
        for (let i = 0; i < ranked.length; i++) {
            const index = ranked[i];
            if (!Number.isInteger(index) || index < 0 || index >= choices.length) {
                throw new InvalidAllocationInputError(
                    `preferences[${JSON.stringify(person)}][${i}] must be an integer activity index in [0, ${choices.length})`
                );
            }
            if (rankedIds.has(index)) {
                throw new InvalidAllocationInputError(`duplicate activity index ${index} for ${JSON.stringify(person)}`);
            }
            rankedIds.add(index);
        }
    }
    return people;
}

function validateResult(
    people: string[],
    choices: string[],
    capacities: number[],
    preferences: Record<string, number[]>,
    allocations: Record<string, string>,
    objective: Objective,
    totalCost: number
): void {
    const indexByName = new Map(choices.map((name, i) => [name, i]));
    const used = Array(choices.length).fill(0);
    let cost = 0;
    for (const person of people) {
        const index = indexByName.get(allocations[person]);
        if (index === undefined) {
            throw new AllocationInvariantError(`missing or unknown assignment for ${JSON.stringify(person)}`);
        }
        const rank = preferences[person].indexOf(index);
        if (rank < 0) {
            throw new AllocationInvariantError(`unranked assignment for ${JSON.stringify(person)}`);
        }
        if (++used[index] > capacities[index]) {
            throw new AllocationInvariantError(`capacity exceeded for ${choices[index]}`);
        }
        cost += calculateCost(rank, objective);
    }
    if (!Number.isSafeInteger(cost) || cost !== totalCost) {
        throw new AllocationInvariantError("reconstructed cost is unsafe or differs from flow cost");
    }
}

/** Assign one ranked activity per participant. See lib/optimisation.md for the contract. */
export function allocate(
    choices: string[],
    capacities: number[],
    preferences: Record<string, number[]>,
    objective: Objective = "maximise_first_choice"
): AllocationResult {
    const people = validateInputs(choices, capacities, preferences, objective);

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
        throw new InfeasibleAllocationError();
    }

    const allocations: Record<string, string> = Object.create(null);
    for (let i = 0; i < p; i++){
        for (const edge of graph[i+1]){
            if (
                edge.to >= p + 1 &&
                edge.to < sink &&
                edge.capacity === 0
            ){
                const choiceIndex = edge.to - p - 1;

                if (Object.hasOwn(allocations, people[i])) {
                    throw new AllocationInvariantError(`multiple assignments for ${JSON.stringify(people[i])}`);
                }
                allocations[people[i]] = choices[choiceIndex];
            }
        }
    }

    validateResult(people, choices, capacities, preferences, allocations, objective, totalCost);

    return {
        allocations,
        objective,
        totalCost,
        statistics: calculateStatistics(
            choices,
            preferences,
            allocations
        )
    }
}