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
    title: 'Round 1 – Beginner Level',
    level: 'Basic Computer & Programming Knowledge',
    buzzSeconds: 12,
    answerSeconds: 5,
    questions: [
      {
        no: 1,
        question: 'Which of the following Python data types is immutable?',
        options: [
          { label: 'A', text: 'List' },
          { label: 'B', text: 'Dictionary' },
          { label: 'C', text: 'Tuple' },
          { label: 'D', text: 'Set' },
        ],
        correctOption: 'C',
        answer: 'Tuple',
      },
      {
        no: 2,
        question: 'Which HTML tag is used to create a hyperlink?',
        options: [
          { label: 'A', text: '<link>' },
          { label: 'B', text: '<a>' },
          { label: 'C', text: '<href>' },
          { label: 'D', text: '<url>' },
        ],
        correctOption: 'B',
        answer: '<a>',
      },
      {
        no: 3,
        question: 'Which CSS property is used to change the text colour?',
        options: [
          { label: 'A', text: 'font-style' },
          { label: 'B', text: 'background-color' },
          { label: 'C', text: 'text-style' },
          { label: 'D', text: 'color' },
        ],
        correctOption: 'D',
        answer: 'color',
      },
      {
        no: 4,
        question: 'Which symbol is used for single-line comments in Python?',
        options: [
          { label: 'A', text: '//' },
          { label: 'B', text: '#' },
          { label: 'C', text: '<!-- -->' },
          { label: 'D', text: '**' },
        ],
        correctOption: 'B',
        answer: '#',
      },
      {
        no: 5,
        question: 'Which HTML tag is used to insert an image?',
        options: [
          { label: 'A', text: '<picture>' },
          { label: 'B', text: '<image>' },
          { label: 'C', text: '<img>' },
          { label: 'D', text: '<src>' },
        ],
        correctOption: 'C',
        answer: '<img>',
      },
      {
        no: 6,
        question: 'What does CPU stand for?',
        options: [
          { label: 'A', text: 'Central Processing Unit' },
          { label: 'B', text: 'Computer Processing Utility' },
          { label: 'C', text: 'Central Program Unit' },
          { label: 'D', text: 'Control Processing User' },
        ],
        correctOption: 'A',
        answer: 'Central Processing Unit',
      },
      {
        no: 7,
        question: 'Which SQL command is used to retrieve data from a database?',
        options: [
          { label: 'A', text: 'INSERT' },
          { label: 'B', text: 'UPDATE' },
          { label: 'C', text: 'SELECT' },
          { label: 'D', text: 'DELETE' },
        ],
        correctOption: 'C',
        answer: 'SELECT',
      },
      {
        no: 8,
        question: 'Which of the following is used to store data temporarily while a computer is running?',
        options: [
          { label: 'A', text: 'ROM' },
          { label: 'B', text: 'RAM' },
          { label: 'C', text: 'Hard Disk' },
          { label: 'D', text: 'SSD' },
        ],
        correctOption: 'B',
        answer: 'RAM',
      },
      {
        no: 9,
        question: 'What does URL stand for?',
        options: [
          { label: 'A', text: 'Universal Reference Link' },
          { label: 'B', text: 'Uniform Resource Locator' },
          { label: 'C', text: 'Unified Resource Location' },
          { label: 'D', text: 'Universal Routing Location' },
        ],
        correctOption: 'B',
        answer: 'Uniform Resource Locator',
      },
      {
        no: 10,
        question: 'Which Python function is used to find the length of a list?',
        options: [
          { label: 'A', text: 'size()' },
          { label: 'B', text: 'count()' },
          { label: 'C', text: 'length()' },
          { label: 'D', text: 'len()' },
        ],
        correctOption: 'D',
        answer: 'len()',
      },
    ],
  },
  {
    round: 2,
    title: 'Round 2 – Intermediate Level',
    level: 'Programming Logic, Web Development & Database Concepts',
    buzzSeconds: 15,
    answerSeconds: 5,
    questions: [
      {
        no: 1,
        question: 'What will be the output of this Python code?',
        code: 'x = [1, 2, 3]\nx.append([4, 5])\nprint(len(x))',
        options: [
          { label: 'A', text: '3' },
          { label: 'B', text: '4' },
          { label: 'C', text: '5' },
          { label: 'D', text: '6' },
        ],
        correctOption: 'B',
        answer: '4',
      },
      {
        no: 2,
        question: 'Which operator checks both value and data type equality in JavaScript?',
        options: [
          { label: 'A', text: '==' },
          { label: 'B', text: '=' },
          { label: 'C', text: '===' },
          { label: 'D', text: '!=' },
        ],
        correctOption: 'C',
        answer: '===',
      },
      {
        no: 3,
        question: 'Which SQL clause filters individual rows before grouping?',
        options: [
          { label: 'A', text: 'HAVING' },
          { label: 'B', text: 'WHERE' },
          { label: 'C', text: 'ORDER BY' },
          { label: 'D', text: 'GROUP BY' },
        ],
        correctOption: 'B',
        answer: 'WHERE',
      },
      {
        no: 4,
        question: 'Which Git command switches to an existing branch?',
        options: [
          { label: 'A', text: 'git push' },
          { label: 'B', text: 'git merge' },
          { label: 'C', text: 'git switch' },
          { label: 'D', text: 'git commit' },
        ],
        correctOption: 'C',
        answer: 'git switch',
      },
      {
        no: 5,
        question: 'What does HTTP status code 404 indicate?',
        options: [
          { label: 'A', text: 'Server Error' },
          { label: 'B', text: 'Unauthorized' },
          { label: 'C', text: 'Not Found' },
          { label: 'D', text: 'Success' },
        ],
        correctOption: 'C',
        answer: 'Not Found',
      },
      {
        no: 6,
        question: 'In CSS Flexbox, which property aligns items along the main axis?',
        options: [
          { label: 'A', text: 'align-items' },
          { label: 'B', text: 'justify-content' },
          { label: 'C', text: 'flex-direction' },
          { label: 'D', text: 'align-content' },
        ],
        correctOption: 'B',
        answer: 'justify-content',
      },
      {
        no: 7,
        question: 'What will be the output of this C code?',
        code: 'int a = 7;\nint b = 2;\nprintf("%d", a / b);',
        options: [
          { label: 'A', text: '3.5' },
          { label: 'B', text: '4' },
          { label: 'C', text: '3' },
          { label: 'D', text: '2' },
        ],
        correctOption: 'C',
        answer: '3',
      },
      {
        no: 8,
        question: 'Which data structure is primarily used in Breadth-First Search (BFS)?',
        options: [
          { label: 'A', text: 'Stack' },
          { label: 'B', text: 'Queue' },
          { label: 'C', text: 'Heap' },
          { label: 'D', text: 'Linked List' },
        ],
        correctOption: 'B',
        answer: 'Queue',
      },
      {
        no: 9,
        question: 'What is the main purpose of a Primary Key in a database?',
        options: [
          { label: 'A', text: 'To sort records' },
          { label: 'B', text: 'To uniquely identify each record' },
          { label: 'C', text: 'To connect to the internet' },
          { label: 'D', text: 'To encrypt database records' },
        ],
        correctOption: 'B',
        answer: 'Unique identification',
      },
      {
        no: 10,
        question: 'What will this JavaScript code print?',
        code: 'let x = 5;\nlet y = "5";\n\nconsole.log(x + Number(y));',
        options: [
          { label: 'A', text: '55' },
          { label: 'B', text: '10' },
          { label: 'C', text: '5' },
          { label: 'D', text: 'NaN' },
        ],
        correctOption: 'B',
        answer: '10',
      },
    ],
  },
  {
    round: 3,
    title: 'Round 3 – Advanced Level',
    level: 'Programming Logic, Tricky Outputs & Computer Science Concepts',
    buzzSeconds: 25,
    answerSeconds: 7,
    questions: [
      {
        no: 1,
        question: 'What will be the output of this Python code?',
        code: 'a = [5, 10, 15]\nb = a\nb[0] = 99\n\nprint(a[0])',
        options: [
          { label: 'A', text: '5' },
          { label: 'B', text: '10' },
          { label: 'C', text: '99' },
          { label: 'D', text: 'Error' },
        ],
        correctOption: 'C',
        answer: '99',
      },
      {
        no: 2,
        question: 'What will be the output of this JavaScript code?',
        code: 'console.log("5" + 2 + 3);',
        options: [
          { label: 'A', text: '10' },
          { label: 'B', text: '523' },
          { label: 'C', text: '55' },
          { label: 'D', text: '15' },
        ],
        correctOption: 'B',
        answer: '523',
      },
      {
        no: 3,
        question: 'What will be the output of this C code?',
        code: 'int a = 17;\nint b = 5;\n\nprintf("%d", a / b);',
        options: [
          { label: 'A', text: '3.4' },
          { label: 'B', text: '4' },
          { label: 'C', text: '3' },
          { label: 'D', text: '5' },
        ],
        correctOption: 'C',
        answer: '3',
      },
      {
        no: 4,
        question: 'Consider the students table below. What will this query return?',
        details: ['Score values: 10, NULL, 20, NULL, 30'],
        code: 'SELECT COUNT(score) FROM students;',
        options: [
          { label: 'A', text: '5' },
          { label: 'B', text: '4' },
          { label: 'C', text: '3' },
          { label: 'D', text: '2' },
        ],
        correctOption: 'C',
        answer: '3',
      },
      {
        no: 5,
        question: 'What will be the output of this Python code?',
        code: 'def show(n):\n    if n == 0:\n        return\n\n    print(n, end=" ")\n    show(n - 1)\n\nshow(3)',
        options: [
          { label: 'A', text: '1 2 3' },
          { label: 'B', text: '3 2 1' },
          { label: 'C', text: '3 3 3' },
          { label: 'D', text: '1 1 1' },
        ],
        correctOption: 'B',
        answer: '3 2 1',
      },
      {
        no: 6,
        question: 'Which keyword is used to prevent a class from being inherited in Java?',
        options: [
          { label: 'A', text: 'static' },
          { label: 'B', text: 'final' },
          { label: 'C', text: 'private' },
          { label: 'D', text: 'protected' },
        ],
        correctOption: 'B',
        answer: 'final',
      },
      {
        no: 7,
        question: 'Which SQL JOIN returns only the records that have matching values in both tables?',
        options: [
          { label: 'A', text: 'LEFT JOIN' },
          { label: 'B', text: 'RIGHT JOIN' },
          { label: 'C', text: 'FULL JOIN' },
          { label: 'D', text: 'INNER JOIN' },
        ],
        correctOption: 'D',
        answer: 'INNER JOIN',
      },
      {
        no: 8,
        question: 'What is the most important requirement for applying Binary Search to a collection?',
        options: [
          { label: 'A', text: 'The collection must be sorted.' },
          { label: 'B', text: 'The collection must contain unique elements.' },
          { label: 'C', text: 'The collection must be a linked list.' },
          { label: 'D', text: 'The collection must contain even numbers.' },
        ],
        correctOption: 'A',
        answer: 'Collection must be sorted',
      },
      {
        no: 9,
        question: 'Two processes are waiting for resources held by each other, and neither can proceed. What is this situation called?',
        options: [
          { label: 'A', text: 'Starvation' },
          { label: 'B', text: 'Deadlock' },
          { label: 'C', text: 'Paging' },
          { label: 'D', text: 'Fragmentation' },
        ],
        correctOption: 'B',
        answer: 'Deadlock',
      },
      {
        no: 10,
        question: 'Which HTTP method is commonly used to partially update an existing resource?',
        options: [
          { label: 'A', text: 'GET' },
          { label: 'B', text: 'POST' },
          { label: 'C', text: 'PATCH' },
          { label: 'D', text: 'DELETE' },
        ],
        correctOption: 'C',
        answer: 'PATCH',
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
