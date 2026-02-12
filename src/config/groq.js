import { Groq } from 'groq-sdk';

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY
});

const evaluateAnswer = async (question, answer, type) => {
  try {
    const prompt = `You are an expert evaluator. Evaluate the following answer to the coding/technical question.

Question: ${question}
Answer Type: ${type}
Student Answer: ${answer}

${
  type === 'code'
    ? `Evaluate the code for:
1. Correctness
2. Best practices
3. Performance
Provide a score 0-100 and specific feedback.`
    : `Evaluate the answer for:
1. Accuracy
2. Completeness
3. Clarity
Provide a score 0-100 and specific feedback.`
}

Response format:
Score: [0-100]
Feedback: [Your detailed feedback]`
    ;

    const message = await groq.messages.create({
      model: process.env.GROQ_MODEL || 'mixtral-8x7b-32768',
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: prompt
        }
      ]
    });

    const response = message.content[0].text;
    const scoreMatch = response.match(/Score:\s*(\d+)/);
    const feedbackMatch = response.match(/Feedback:\s*([\s\S]*)/);

    return {
      score: scoreMatch ? parseInt(scoreMatch[1]) : 50,
      feedback: feedbackMatch ? feedbackMatch[1].trim() : response,
      timestamp: new Date()
    };
  } catch (error) {
    console.error('Groq evaluation error:', error.message);
    return {
      score: 0,
      feedback: 'Unable to evaluate at this time',
      error: error.message
    };
  }
};

const generateQuestions = async (topic, difficulty, count = 5) => {
  try {
    const prompt = `Generate ${count} ${difficulty} level coding/technical interview questions about "${topic}".

Format each question as:
Q[number]: [Question text]
Type: [multiple-choice/code/essay]
Options: [comma separated options if multiple-choice]
---

Make questions realistic and educational.`;

    const message = await groq.messages.create({
      model: process.env.GROQ_MODEL || 'mixtral-8x7b-32768',
      max_tokens: 2048,
      messages: [
        {
          role: 'user',
          content: prompt
        }
      ]
    });

    return {
      success: true,
      questions: message.content[0].text,
      timestamp: new Date()
    };
  } catch (error) {
    console.error('Groq generation error:', error.message);
    return {
      success: false,
      error: error.message
    };
  }
};

export { groq, evaluateAnswer, generateQuestions };
