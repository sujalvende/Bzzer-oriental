export type OptionLabel = 'A' | 'B' | 'C' | 'D'

export interface QuestionOption {
  label: OptionLabel
  text: string
}

export interface QuizQuestion {
  no: number
  question: string
  details?: string[]
  code?: string
  options: QuestionOption[]
  correctOption: OptionLabel
  answer: string
}

export interface QuizRound {
  round: number
  title: string
  level: string
  buzzSeconds: number
  answerSeconds: number
  questions: QuizQuestion[]
}

export const ROUND_TIMINGS: Record<number, { buzzSeconds: number; answerSeconds: number }> = {
  1: { buzzSeconds: 12, answerSeconds: 5 },
  2: { buzzSeconds: 15, answerSeconds: 5 },
  3: { buzzSeconds: 25, answerSeconds: 7 },
}

export function getRoundTiming(roundNumber: number) {
  return ROUND_TIMINGS[roundNumber] ?? { buzzSeconds: 25, answerSeconds: 7 }
}

export const QUIZ_ROUNDS: QuizRound[] = [
  {
    round: 1,
    title: 'Round 1 – Basic to Intermediate',
    level: 'Level 1',
    buzzSeconds: 12,
    answerSeconds: 5,
    questions: [
      {
        no: 1,
        question: 'What will be the output of this C code?',
        code: 'int x = 14;\nprintf("%d", x / 4 + x % 4);',
        options: [
          { label: 'A', text: '3' },
          { label: 'B', text: '4' },
          { label: 'C', text: '5' },
          { label: 'D', text: '6' },
        ],
        correctOption: 'C',
        answer: '5',
      },
      {
        no: 2,
        question: 'What will this Python code print?',
        code: 'word = "BUZZER"\nprint(word[1:5:2])',
        options: [
          { label: 'A', text: 'BZ' },
          { label: 'B', text: 'UZ' },
          { label: 'C', text: 'ZR' },
          { label: 'D', text: 'UZR' },
        ],
        correctOption: 'B',
        answer: 'UZ',
      },
      {
        no: 3,
        question: 'Which data structure follows the FIFO principle?',
        options: [
          { label: 'A', text: 'Stack' },
          { label: 'B', text: 'Queue' },
          { label: 'C', text: 'Tree' },
          { label: 'D', text: 'Graph' },
        ],
        correctOption: 'B',
        answer: 'Queue',
      },
      {
        no: 4,
        question: 'What will be the output of this C code?',
        code: 'int x = 5;\nif (x++ == 5)\n    printf("%d", x);',
        options: [
          { label: 'A', text: '5' },
          { label: 'B', text: '6' },
          { label: 'C', text: '7' },
          { label: 'D', text: 'Compilation Error' },
        ],
        correctOption: 'B',
        answer: '6',
      },
      {
        no: 5,
        question: 'What does SMTP stand for?',
        options: [
          { label: 'A', text: 'Simple Mail Transfer Protocol' },
          { label: 'B', text: 'Secure Mail Transfer Protocol' },
          { label: 'C', text: 'System Message Transfer Protocol' },
          { label: 'D', text: 'Simple Message Text Protocol' },
        ],
        correctOption: 'A',
        answer: 'SMTP (Simple Mail Transfer Protocol)',
      },
      {
        no: 6,
        question: 'Which OSI layer is responsible for routing?',
        options: [
          { label: 'A', text: 'Data Link Layer' },
          { label: 'B', text: 'Transport Layer' },
          { label: 'C', text: 'Network Layer' },
          { label: 'D', text: 'Session Layer' },
        ],
        correctOption: 'C',
        answer: 'Network Layer',
      },
      {
        no: 7,
        question: 'What will be the value of x after this statement?',
        code: 'int x = 10;\nx = x ^ 7;',
        options: [
          { label: 'A', text: '12' },
          { label: 'B', text: '13' },
          { label: 'C', text: '14' },
          { label: 'D', text: '17' },
        ],
        correctOption: 'B',
        answer: '13',
      },
      {
        no: 8,
        question: 'What is the standard extension of a Python file?',
        options: [
          { label: 'A', text: '.java' },
          { label: 'B', text: '.html' },
          { label: 'C', text: '.cpp' },
          { label: 'D', text: '.py' },
        ],
        correctOption: 'D',
        answer: '.py',
      },
      {
        no: 9,
        question: 'What will be the output of this C code?',
        code: 'int a = 2, b = 3;\nprintf("%d", a++ + ++b);',
        options: [
          { label: 'A', text: '5' },
          { label: 'B', text: '6' },
          { label: 'C', text: '7' },
          { label: 'D', text: '8' },
        ],
        correctOption: 'B',
        answer: '6',
      },
      {
        no: 10,
        question: 'Which memory is used to store BIOS/UEFI firmware?',
        options: [
          { label: 'A', text: 'RAM' },
          { label: 'B', text: 'Flash ROM' },
          { label: 'C', text: 'Cache Memory' },
          { label: 'D', text: 'Virtual Memory' },
        ],
        correctOption: 'B',
        answer: 'Flash ROM',
      },
    ],
  },
  {
    round: 2,
    title: 'Round 2 – Intermediate to Advanced',
    level: 'Level 2',
    buzzSeconds: 15,
    answerSeconds: 5,
    questions: [
      {
        no: 1,
        question: 'What is the time complexity of searching in a balanced Binary Search Tree?',
        options: [
          { label: 'A', text: 'O(1)' },
          { label: 'B', text: 'O(n)' },
          { label: 'C', text: 'O(log n)' },
          { label: 'D', text: 'O(n log n)' },
        ],
        correctOption: 'C',
        answer: 'O(log n)',
      },
      {
        no: 2,
        question: 'Which SQL clause is used to filter grouped records?',
        options: [
          { label: 'A', text: 'WHERE' },
          { label: 'B', text: 'ORDER BY' },
          { label: 'C', text: 'GROUP BY' },
          { label: 'D', text: 'HAVING' },
        ],
        correctOption: 'D',
        answer: 'HAVING',
      },
      {
        no: 3,
        question: 'Which team is returned by this SQL filter?',
        details: ['Team totals: A = 20, B = 18, C = 9'],
        code: 'HAVING SUM(points) >= 20;',
        options: [
          { label: 'A', text: 'Team A only' },
          { label: 'B', text: 'Teams A and B' },
          { label: 'C', text: 'Team B only' },
          { label: 'D', text: 'All three teams' },
        ],
        correctOption: 'A',
        answer: 'Team A only',
      },
      {
        no: 4,
        question: 'What is the default port number of HTTPS?',
        options: [
          { label: 'A', text: '80' },
          { label: 'B', text: '443' },
          { label: 'C', text: '21' },
          { label: 'D', text: '25' },
        ],
        correctOption: 'B',
        answer: '443',
      },
      {
        no: 5,
        question: 'Which algorithm finds the shortest path in a weighted graph with non-negative edge weights?',
        options: [
          { label: 'A', text: 'Breadth-First Search' },
          { label: 'B', text: 'Bellman-Ford Algorithm' },
          { label: 'C', text: "Dijkstra's Algorithm" },
          { label: 'D', text: 'Depth-First Search' },
        ],
        correctOption: 'C',
        answer: "Dijkstra's Algorithm",
      },
      {
        no: 6,
        question: 'What will be the output of this JavaScript code?',
        code: 'const original = [2, 4, 6];\nconst copy = original;\n\ncopy[1] = copy[0] + copy[2];\n\nconsole.log(original[1]);',
        options: [
          { label: 'A', text: '4' },
          { label: 'B', text: '6' },
          { label: 'C', text: '8' },
          { label: 'D', text: '10' },
        ],
        correctOption: 'C',
        answer: '8',
      },
      {
        no: 7,
        question: 'What does DOM stand for in web development?',
        options: [
          { label: 'A', text: 'Data Object Management' },
          { label: 'B', text: 'Document Object Model' },
          { label: 'C', text: 'Digital Ordinance Model' },
          { label: 'D', text: 'Document Orientation Method' },
        ],
        correctOption: 'B',
        answer: 'Document Object Model',
      },
      {
        no: 8,
        question: 'What will this JavaScript statement print?',
        code: 'console.log("5" + 2 * 3);',
        options: [
          { label: 'A', text: '21' },
          { label: 'B', text: '56' },
          { label: 'C', text: '15' },
          { label: 'D', text: '523' },
        ],
        correctOption: 'B',
        answer: '56',
      },
      {
        no: 9,
        question: 'You are on the main branch. After this command, which branch are you still on?',
        code: 'git branch feature-x',
        options: [
          { label: 'A', text: 'main' },
          { label: 'B', text: 'feature-x' },
          { label: 'C', text: 'Both branches' },
          { label: 'D', text: 'Detached HEAD' },
        ],
        correctOption: 'A',
        answer: 'main',
      },
      {
        no: 10,
        question: 'A table contains marks: 10, NULL, 20, NULL. What does this query return?',
        code: 'SELECT COUNT(marks) FROM results;',
        options: [
          { label: 'A', text: '4' },
          { label: 'B', text: '3' },
          { label: 'C', text: '2' },
          { label: 'D', text: '0' },
        ],
        correctOption: 'C',
        answer: '2',
      },
    ],
  },
  {
    round: 3,
    title: 'Round 3 – Expert Challenge',
    level: 'Level 3',
    buzzSeconds: 25,
    answerSeconds: 7,
    questions: [
      {
        no: 1,
        question: 'What is the output of this C program?',
        code: 'void move(int *p) {\n    p++;\n    printf("%d ", *p);\n}\n\nint main() {\n    int a[] = {10, 20, 30};\n    int *p = a;\n\n    move(p);\n    printf("%d", *p);\n}',
        options: [
          { label: 'A', text: '20 10' },
          { label: 'B', text: '20 20' },
          { label: 'C', text: '10 20' },
          { label: 'D', text: '30 10' },
        ],
        correctOption: 'A',
        answer: '20 10',
      },
      {
        no: 2,
        question: 'What is the exact output of this JavaScript code?',
        code: 'console.log("A");\n\nsetTimeout(() => console.log("B"), 0);\n\nPromise.resolve()\n    .then(() => {\n        console.log("C");\n        return Promise.resolve();\n    })\n    .then(() => console.log("D"));\n\nconsole.log("E");',
        options: [
          { label: 'A', text: 'A, B, C, D, E' },
          { label: 'B', text: 'A, E, B, C, D' },
          { label: 'C', text: 'A, E, C, D, B' },
          { label: 'D', text: 'A, C, D, E, B' },
        ],
        correctOption: 'C',
        answer: 'A, E, C, D, B',
      },
      {
        no: 3,
        question: 'Assume the subquery returns 7 and NULL, and Users.id contains no NULL values. What does this query return?',
        code: 'WHERE id NOT IN (SELECT user_id FROM Orders);',
        options: [
          { label: 'A', text: 'All users except user 7' },
          { label: 'B', text: 'Only user 7' },
          { label: 'C', text: 'No rows' },
          { label: 'D', text: 'A syntax error' },
        ],
        correctOption: 'C',
        answer: 'No rows',
      },
      {
        no: 4,
        question: 'Is this transaction schedule conflict-serializable?',
        code: 'R1(X)   R2(X)   W1(X)   W2(X)',
        options: [
          { label: 'A', text: 'Yes, equivalent to T1 then T2' },
          { label: 'B', text: 'Yes, equivalent to T2 then T1' },
          { label: 'C', text: 'No, the precedence graph contains a cycle' },
          { label: 'D', text: 'Yes, because both transactions read the same variable' },
        ],
        correctOption: 'C',
        answer: 'Precedence graph contains a cycle',
      },
      {
        no: 5,
        question: 'What is the final LPS value for this KMP pattern?',
        code: 'ABABCABAB',
        options: [
          { label: 'A', text: '2' },
          { label: 'B', text: '3' },
          { label: 'C', text: '4' },
          { label: 'D', text: '5' },
        ],
        correctOption: 'C',
        answer: '4',
      },
      {
        no: 6,
        question: 'A TLB lookup misses, but the page table shows the page is valid and already in physical memory. What happens next?',
        options: [
          { label: 'A', text: 'A page fault occurs immediately' },
          { label: 'B', text: 'The process is terminated' },
          { label: 'C', text: 'The page table is consulted and the translation can be loaded into the TLB' },
          { label: 'D', text: 'The operating system deletes the page' },
        ],
        correctOption: 'C',
        answer: 'TLB updated after page-table lookup',
      },
      {
        no: 7,
        question: 'A weighted graph has negative edge weights but no negative-weight cycles. Which algorithm finds single-source shortest paths?',
        options: [
          { label: 'A', text: "Dijkstra's Algorithm" },
          { label: 'B', text: "Prim's Algorithm" },
          { label: 'C', text: 'Bellman-Ford Algorithm' },
          { label: 'D', text: "Kruskal's Algorithm" },
        ],
        correctOption: 'C',
        answer: 'Bellman-Ford Algorithm',
      },
      {
        no: 8,
        question: 'With path compression and union by rank, what is the amortized time complexity per DSU operation?',
        options: [
          { label: 'A', text: 'O(log n)' },
          { label: 'B', text: 'O(α(n))' },
          { label: 'C', text: 'O(n)' },
          { label: 'D', text: 'O(1) worst-case' },
        ],
        correctOption: 'B',
        answer: 'O(α(n))',
      },
      {
        no: 9,
        question: 'Two Java threads each execute counter++ 1,000 times on a shared volatile int. Which statement is correct?',
        code: 'volatile int counter = 0;\n\n// Each of two threads executes counter++ 1,000 times.',
        options: [
          { label: 'A', text: 'The final value is always 2,000' },
          { label: 'B', text: 'The final value is always 1,000' },
          { label: 'C', text: 'Volatile makes each increment atomic' },
          { label: 'D', text: 'The final value is not guaranteed to be 2,000 because increments are not atomic' },
        ],
        correctOption: 'D',
        answer: 'Increment is not atomic',
      },
      {
        no: 10,
        question: 'What is the behaviour of this C code?',
        code: 'int i = 1;\nprintf("%d %d", i++, i++);',
        options: [
          { label: 'A', text: 'It always prints 1 2' },
          { label: 'B', text: 'It always prints 2 1' },
          { label: 'C', text: 'It has undefined behaviour' },
          { label: 'D', text: 'It causes a compilation error in every C compiler' },
        ],
        correctOption: 'C',
        answer: 'Undefined behaviour',
      },
    ],
  },
]

export function getQuestionFor(roundNumber: number, questionNumber: number) {
  const round = QUIZ_ROUNDS.find((r) => r.round === roundNumber)
  if (!round) return { round: undefined, question: undefined }
  const question = round.questions.find((q) => q.no === questionNumber)
  return { round, question }
}
