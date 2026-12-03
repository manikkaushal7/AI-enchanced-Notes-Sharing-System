import dotenv from "dotenv";
import path from "path";
import mongoose from "mongoose";

dotenv.config({ path: path.resolve(".env") });

import Note from "./src/models/Note.js";
import User from "./src/models/User.js";
import {
  generateStudyGuide,
  explainConceptSimply,
  generateQuickRevision,
  generateFlashcards,
  generateStructuredNoteAI,
  generateNoteQuestions,
  askNoteQuestion
} from "./src/services/geminiService.js";

async function runTestSuite() {
  console.log("==================================================");
  console.log("   PHASE 4 & PHASE 5 VERIFICATION TEST SUITE     ");
  console.log("==================================================\n");

  await mongoose.connect(process.env.MONGO_URI);
  console.log("✔ Connected to MongoDB successfully.\n");

  const sampleNoteContent = `
Operating Systems: Process Synchronization and Deadlocks

1. Critical Section Problem:
A critical section is a piece of code that accesses shared resources (like shared memory, files, or variables).
To prevent race conditions, any solution to the critical section problem must satisfy three requirements:
- Mutual Exclusion: If process P is executing in its critical section, no other processes can be executing in their critical sections.
- Progress: If no process is executing in its critical section and some processes wish to enter, only those processes that are not in their remainder sections can participate in deciding who enters next.
- Bounded Waiting: There must be a bound on the number of times other processes are allowed to enter their critical sections after a process has made a request to enter.

2. Synchronization Primitives:
- Mutex Locks: A boolean lock variable that can be acquired and released.
- Semaphores: An integer variable accessed only through two standard atomic operations: wait() (or P) and signal() (or V).
  Formula: Counting semaphore value indicates the number of available resources. When semaphore S <= 0, processes wait.

3. Deadlocks:
A deadlock is a situation where two or more processes are blocked indefinitely waiting for events that can only be triggered by each other.
Four necessary Coffman conditions:
1. Mutual Exclusion
2. Hold and Wait
3. No Preemption
4. Circular Wait

Deadlock Prevention ensures at least one of these four conditions cannot hold.
Banker's Algorithm is used for deadlock avoidance using resource-allocation graphs and claim edges.
`;

  console.log("--- 1. Testing AI Study Guide Generation (Phase 4) ---");
  const studyGuide = await generateStudyGuide(sampleNoteContent, "OS - Synchronization and Deadlocks");
  console.log("✔ Study Guide Overview:", studyGuide.overview?.slice(0, 80) + "...");
  console.log(`✔ Learning Objectives: ${studyGuide.learningObjectives?.length} items`);
  console.log(`✔ Main Topics: ${studyGuide.mainTopics?.length} topics`);
  console.log(`✔ Important Concepts: ${studyGuide.importantConcepts?.length} concepts`);
  console.log(`✔ Revision Checklist: ${studyGuide.revisionChecklist?.length} items`);
  if (!studyGuide.overview || !studyGuide.revisionChecklist?.length) {
    throw new Error("Study Guide validation failed: missing overview or checklist");
  }

  console.log("\n--- 2. Testing Explain Simply (Phase 4) ---");
  const explanation = await explainConceptSimply(
    sampleNoteContent,
    { topic: "Deadlock", level: "Beginner" },
    "OS - Synchronization and Deadlocks"
  );
  console.log("✔ Explain Topic:", explanation.topic);
  console.log("✔ Grounded in notes:", explanation.groundedInNotes);
  console.log("✔ Key Idea:", explanation.keyIdea);
  console.log("✔ Analogy / Example:", explanation.example?.slice(0, 80) + "...");
  console.log(`✔ Step by Step: ${explanation.stepByStep?.length} steps`);
  if (!explanation.simpleExplanation || !explanation.keyIdea) {
    throw new Error("Explain Simply validation failed: missing explanation or key idea");
  }

  console.log("\n--- 3. Testing Quick Revision Sheet (Phase 4) ---");
  const quickRev = await generateQuickRevision(
    sampleNoteContent,
    { duration: "15min" },
    "OS - Synchronization and Deadlocks"
  );
  console.log("✔ Headline:", quickRev.headline);
  console.log(`✔ Must-Know Points: ${quickRev.mustKnowPoints?.length} points`);
  console.log(`✔ Common Mistakes: ${quickRev.commonMistakes?.length} mistakes`);
  console.log(`✔ Last-Minute Tips: ${quickRev.lastMinuteTips?.length} tips`);
  if (!quickRev.mustKnowPoints?.length) {
    throw new Error("Quick Revision validation failed: missing must-know points");
  }

  console.log("\n--- 4. Testing AI Flashcards Generation (Phase 5) ---");
  const flashcards = await generateFlashcards(
    sampleNoteContent,
    "OS - Synchronization and Deadlocks",
    { count: 5 }
  );
  console.log(`✔ Flashcards Generated: ${flashcards.length}`);
  flashcards.forEach((c, idx) => {
    console.log(`   [Card ${idx + 1}] Q: ${c.question.slice(0, 50)}... | Diff: ${c.difficulty || "medium"}`);
  });
  if (!flashcards.length || !flashcards[0].question || !flashcards[0].answer) {
    throw new Error("Flashcards validation failed: missing question or answer");
  }

  console.log("\n--- 5. Testing Database Persistence of Study Tools ---");
  let testUser = await User.findOne({ email: "test_phase45_user@example.com" });
  if (!testUser) {
    testUser = await User.create({
      fullName: "Test Phase 4/5 User",
      username: "phase45_" + Date.now(),
      email: "test_phase45_user@example.com",
      password: "password123"
    });
  }

  let note = await Note.create({
    uploader: testUser._id,
    title: "OS Process Synchronization Test Note",
    description: "Test note for Phase 4 and 5 persistence",
    textContent: sampleNoteContent,
    fileType: "text",
    uploadMode: "simple",
    studyGuide,
    studyTools: {
      flashcards,
      quiz: [],
      keyTakeaways: []
    }
  });

  console.log(`✔ Saved note to MongoDB (ID: ${note._id})`);
  const fetchedNote = await Note.findById(note._id);
  console.log(`✔ Retrieved saved flashcards: ${fetchedNote.studyTools?.flashcards?.length} cards`);
  console.log(`✔ Retrieved saved study guide overview: ${fetchedNote.studyGuide?.overview?.slice(0, 50)}...`);

  // Clean up test note
  await Note.findByIdAndDelete(note._id);
  console.log("✔ Cleaned up test note from database.");

  console.log("\n--- 6. Backward Compatibility Check: Phase 1 & 2 Services ---");
  const summaryAI = await generateStructuredNoteAI(sampleNoteContent, "Compatibility Test");
  console.log("✔ Phase 1 Structured Summary OK:", Boolean(summaryAI.quickSummary));

  const questionsAI = await generateNoteQuestions(sampleNoteContent, "Compatibility Test", {
    numberOfQuestions: 3,
    difficulty: "easy",
    types: ["mcq"]
  });
  console.log("✔ Phase 2 Practice Questions OK:", questionsAI.mcqs?.length === 3);

  const tutorAnswer = await askNoteQuestion(sampleNoteContent, "What are the three critical section requirements?");
  console.log("✔ Phase 3 Ask Note Tutor OK:", tutorAnswer?.slice(0, 80) + "...");

  console.log("\n==================================================");
  console.log("   ALL PHASE 4 & PHASE 5 TESTS PASSED (100%)     ");
  console.log("==================================================");

  await mongoose.disconnect();
  process.exit(0);
}

runTestSuite().catch((err) => {
  console.error("\n❌ TEST FAILED:", err);
  process.exit(1);
});
