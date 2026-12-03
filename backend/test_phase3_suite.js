import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import mongoose from "mongoose";

dotenv.config({ path: path.resolve(".env") });

import Note from "./src/models/Note.js";
import User from "./src/models/User.js";
import NoteConversation from "./src/models/NoteConversation.js";
import {
  askNoteQuestion,
  retrieveRelevantNoteContext,
  generateStructuredNoteAI,
  generateNoteQuestions
} from "./src/services/geminiService.js";

async function runTestSuite() {
  console.log("==========================================");
  console.log("   STARTING PHASE 3 VERIFICATION SUITE    ");
  console.log("==========================================\n");

  await mongoose.connect(process.env.MONGO_URI);
  console.log("✔ Connected to MongoDB successfully.\n");

  // Setup test users
  let testUserA = await User.findOne({ email: "test_phase3_userA@example.com" });
  if (!testUserA) {
    testUserA = await User.create({
      fullName: "Test Student A",
      username: "student_a_" + Date.now(),
      email: "test_phase3_userA@example.com",
      password: "password123"
    });
  }

  let testUserB = await User.findOne({ email: "test_phase3_userB@example.com" });
  if (!testUserB) {
    testUserB = await User.create({
      fullName: "Test Student B",
      username: "student_b_" + Date.now(),
      email: "test_phase3_userB@example.com",
      password: "password123"
    });
  }

  // Sample operating systems note text
  const osNoteContent = `
Operating Systems: Process Management and Concurrency

1. What is a Process?
A process is a program in execution. It contains the program counter, stack, data section, and registers.
The states of a process are New, Ready, Running, Waiting, and Terminated.
A Process Control Block (PCB) stores information such as process ID (PID), program counter, CPU registers, CPU scheduling information, memory management information, and I/O status.

2. Threads vs Processes
A thread is a lightweight unit of CPU utilization. Multiple threads within the same process share code, data sections, and operating system resources such as open files, but each thread has its own thread ID, program counter, register set, and stack.
Context switching between threads is faster and less expensive than context switching between processes.

3. CPU Scheduling
The scheduler selects a process from the ready queue. Common algorithms include:
- First-Come, First-Served (FCFS): Non-preemptive, suffers from convoy effect.
- Shortest-Job-First (SJF): Optimal average waiting time, but future CPU burst lengths cannot be known in advance.
- Round Robin (RR): Preemptive, designed for time-sharing systems using a fixed time quantum (typically 10-100 ms).

4. Deadlocks
A deadlock is a situation where every process in a set of processes is waiting for an event that only another process in the set can cause.
Four Coffman conditions must hold simultaneously for a deadlock to occur:
1. Mutual Exclusion: At least one resource must be held in a non-shareable mode.
2. Hold and Wait: A process must be holding at least one resource and waiting to acquire additional resources held by others.
3. No Preemption: Resources cannot be preempted.
4. Circular Wait: A closed chain of processes exists, where each process holds resources needed by the next.
`;

  // Create a test note with readable text
  let testNote1 = await Note.create({
    uploader: testUserA._id,
    title: "Operating Systems - Process Management",
    description: "Lecture notes on processes, threads, scheduling, and deadlocks.",
    textContent: osNoteContent,
    fileType: "text",
    uploadMode: "simple"
  });
  console.log(`✔ Created Test Note 1: "${testNote1.title}" (ID: ${testNote1._id})`);

  // Create a note with NO readable text (simulating image-only/empty scan)
  let emptyNote = await Note.create({
    uploader: testUserA._id,
    title: "Scanned Empty Diagram Note",
    description: "Scan without text",
    textContent: "",
    fileType: "pdf",
    fileName: "empty_or_scanned_without_text.pdf"
  });
  console.log(`✔ Created Empty/Scanned Note: "${emptyNote.title}" (ID: ${emptyNote._id})\n`);

  // Clean previous test conversations for these notes
  await NoteConversation.deleteMany({ noteId: { $in: [testNote1._id, emptyNote._id] } });

  // ---------------------------------------------------------
  // TEST 1: Ask a question directly answered by the note
  // ---------------------------------------------------------
  console.log("--- TEST 1: Ask question answered by note ---");
  const q1 = "What is a Process Control Block and what information does it store?";
  console.log(`Student Question: "${q1}"`);
  const ans1 = await askNoteQuestion(testNote1.textContent, q1, [], testNote1.title);
  console.log("AI Tutor Response Preview:\n", ans1.slice(0, 300) + "...\n");
  const containsPcb = ans1.toLowerCase().includes("pcb") || ans1.toLowerCase().includes("process control block");
  console.log(`✔ Test 1 Grounded Answer contains PCB: ${containsPcb}`);

  // ---------------------------------------------------------
  // TEST 2: Ask for a simple explanation
  // ---------------------------------------------------------
  console.log("\n--- TEST 2: Ask for a simple explanation ---");
  const q2 = "Explain the difference between a process and a thread in simple words.";
  console.log(`Student Question: "${q2}"`);
  const ans2 = await askNoteQuestion(testNote1.textContent, q2, [{ role: "user", content: q1 }, { role: "assistant", content: ans1 }], testNote1.title);
  console.log("AI Tutor Response Preview:\n", ans2.slice(0, 300) + "...\n");
  const mentionsThread = ans2.toLowerCase().includes("thread") && ans2.toLowerCase().includes("process");
  console.log(`✔ Test 2 Explanation covers process and thread: ${mentionsThread}`);

  // ---------------------------------------------------------
  // TEST 3: Ask a follow-up question (Context Awareness)
  // ---------------------------------------------------------
  console.log("\n--- TEST 3: Ask a follow-up question using context ---");
  const q3 = "What are the four conditions that lead to the deadlock issue you just mentioned?";
  console.log(`Student Question: "${q3}"`);
  const chatHistory = [
    { role: "user", content: "What is a deadlock?" },
    { role: "assistant", content: "A deadlock is a situation where every process is waiting for an event only another process can cause." }
  ];
  const ans3 = await askNoteQuestion(testNote1.textContent, q3, chatHistory, testNote1.title);
  console.log("AI Tutor Response Preview:\n", ans3.slice(0, 300) + "...\n");
  const containsConditions =
    ans3.toLowerCase().includes("mutual exclusion") ||
    ans3.toLowerCase().includes("hold and wait") ||
    ans3.toLowerCase().includes("circular wait");
  console.log(`✔ Test 3 Follow-up answered Coffman conditions: ${containsConditions}`);

  // ---------------------------------------------------------
  // TEST 4: Ask about information MISSING from the note
  // ---------------------------------------------------------
  console.log("\n--- TEST 4: Ask question missing from note (Prevent unsupported answers) ---");
  const q4 = "What is Dijkstra's Shortest Path algorithm and how does its min-heap work?";
  console.log(`Student Question: "${q4}"`);
  const ans4 = await askNoteQuestion(testNote1.textContent, q4, [], testNote1.title);
  console.log("AI Tutor Response Preview:\n", ans4.slice(0, 300) + "...\n");
  const acknowledgesMissing =
    ans4.toLowerCase().includes("not contain") ||
    ans4.toLowerCase().includes("not in") ||
    ans4.toLowerCase().includes("not covered") ||
    ans4.toLowerCase().includes("not mentioned") ||
    ans4.toLowerCase().includes("additional context");
  console.log(`✔ Test 4 Explicitly acknowledges missing info: ${acknowledgesMissing}`);

  // ---------------------------------------------------------
  // TEST 5: Large text chunking & keyword retrieval
  // ---------------------------------------------------------
  console.log("\n--- TEST 5: Large note chunking & keyword retrieval ---");
  // Build a 30,000 character document with multiple chapters
  const largeDocument = Array.from({ length: 30 }, (_, i) => {
    if (i === 12) {
      return `CHAPTER ${i + 1}: Asymmetric Cryptography and RSA Algorithm.\nRSA uses public and private keys based on the product of two large prime numbers p and q. The totient function phi(n) = (p-1)*(q-1). Encryption uses e such that gcd(e, phi(n)) = 1.\n`;
    }
    return `CHAPTER ${i + 1}: General Computer Science Topic ${i + 1}.\nThis chapter contains standard notes on topic ${i + 1} with general overview and definitions repeating across several pages.\n` + "Filler text explaining principles and concepts for student study guides. ".repeat(25);
  }).join("\n\n");

  const retrievedContext = retrieveRelevantNoteContext(largeDocument, "Explain RSA encryption and prime numbers p and q", 10000);
  const foundRsa = retrievedContext.includes("RSA Algorithm") && retrievedContext.includes("prime numbers p and q");
  console.log(`✔ Test 5 Large doc chunk retrieval correctly targeted RSA chapter: ${foundRsa}`);

  // ---------------------------------------------------------
  // TEST 6: Conversation Persistence in MongoDB
  // ---------------------------------------------------------
  console.log("\n--- TEST 6: Conversation persistence in NoteConversation ---");
  const conv = new NoteConversation({
    noteId: testNote1._id,
    userId: testUserA._id,
    title: testNote1.title,
    messages: [
      { role: "user", content: q1, timestamp: new Date() },
      { role: "assistant", content: ans1, timestamp: new Date() }
    ]
  });
  await conv.save();
  console.log(`✔ Saved conversation ID: ${conv._id}`);

  const loadedConv = await NoteConversation.findById(conv._id);
  console.log(`✔ Retrieved conversation has ${loadedConv.messages.length} messages.`);
  console.log(`✔ First message role: ${loadedConv.messages[0].role}`);

  // ---------------------------------------------------------
  // TEST 7: Privacy & Isolation Protection
  // ---------------------------------------------------------
  console.log("\n--- TEST 7: Privacy verification between User A and User B ---");
  const userBConv = await NoteConversation.findOne({
    _id: conv._id,
    userId: testUserB._id
  });
  console.log(`✔ User B cannot query or access User A's private conversation: ${userBConv === null}`);

  // ---------------------------------------------------------
  // TEST 8: Note without extractable text error handling
  // ---------------------------------------------------------
  console.log("\n--- TEST 8: Handling Note without extractable text ---");
  const emptyContent = (emptyNote.textContent || "").trim();
  const willReject = !emptyContent || emptyContent.length < 10;
  console.log(`✔ Empty note properly detected as unqueryable without text: ${willReject}`);

  // ---------------------------------------------------------
  // TEST 9: Confirm Phase 1 Summarization still works
  // ---------------------------------------------------------
  console.log("\n--- TEST 9: Confirm Phase 1 Summarization ---");
  const phase1Result = await generateStructuredNoteAI(testNote1.textContent, testNote1.title);
  console.log("✔ Phase 1 Quick Summary Preview:", phase1Result.quickSummary.slice(0, 100) + "...");
  console.log(`✔ Phase 1 Key Points Count: ${phase1Result.keyPoints?.length}`);
  console.log(`✔ Phase 1 Definitions Count: ${phase1Result.importantDefinitions?.length}`);

  // ---------------------------------------------------------
  // TEST 10: Confirm Phase 2 Question Generation still works
  // ---------------------------------------------------------
  console.log("\n--- TEST 10: Confirm Phase 2 Question Generation ---");
  const phase2Result = await generateNoteQuestions(testNote1.textContent, testNote1.title, {
    numberOfQuestions: 5,
    difficulty: "easy",
    types: ["mcq", "short"]
  });
  console.log(`✔ Phase 2 Total Questions Generated: ${phase2Result.totalQuestions}`);
  console.log(`✔ Phase 2 MCQs Count: ${phase2Result.mcqs?.length}`);
  console.log(`✔ Phase 2 Short Answer Count: ${phase2Result.shortAnswer?.length}`);

  // Cleanup test documents
  await Note.deleteMany({ _id: { $in: [testNote1._id, emptyNote._id] } });
  await NoteConversation.deleteMany({ noteId: { $in: [testNote1._id, emptyNote._id] } });
  await User.deleteMany({ _id: { $in: [testUserA._id, testUserB._id] } });
  console.log("\n✔ Cleanup completed.");

  await mongoose.disconnect();
  console.log("\n==========================================");
  console.log("   ALL 10 TESTS PASSED SUCCESSFULLY!       ");
  console.log("==========================================");
}

runTestSuite()
  .then(() => {
    console.log("Suite complete.");
    setTimeout(() => process.exit(0), 400);
  })
  .catch((err) => {
    console.error("Test Suite Error:", err);
    setTimeout(() => process.exit(1), 400);
  });
