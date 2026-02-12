import { User, Test, Question } from './models/index.js';
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const questionData = {
    "title": "Find the Sum of Elements in Array",
    "description": "Find is tracking progress over days, summing steps climbed daily. Return the sum of all elements in an array.",
    "slug": "find-sum-of-elements",
    "type": "code",
    "difficulty": "Easy",
    "points": 10,
    "functionTemplate": {
        "python": "def findSum(arr):\n    # enter your code here",
        "java": "public static int findSum(int[] arr) {\n    // enter your code here\n}",
        "cpp": "int findSum(vector<int> arr) {\n    // enter your code here\n}",
        "c": "int findSum(int arr[], int n) {\n    // enter your code here\n}",
        "javascript": "function findSum(arr) {\n    // enter your code here\n}"
    },
    "testCases": [
        {
            "input": "[1, 2, 3, 4, 5]",
            "expectedOutput": "15",
            "explanation": "The sum of elements is 1 + 2 + 3 + 4 + 5 = 15.",
            "isHidden": false,
            "functionCall": {
                "python": "print(findSum([1, 2, 3, 4, 5]))",
                "java": "System.out.println(findSum(new int[]{1, 2, 3, 4, 5}));",
                "cpp": "cout << findSum({1, 2, 3, 4, 5});",
                "c": "printf(\"%d\", findSum((int[]){1, 2, 3, 4, 5}, 5));",
                "javascript": "console.log(findSum([1, 2, 3, 4, 5]));"
            }
        },
        {
            "input": "[10, -5, 15, 7]",
            "expectedOutput": "27",
            "explanation": "The sum of elements is 10 + (-5) + 15 + 7 = 27.",
            "isHidden": false,
            "functionCall": {
                "python": "print(findSum([10, -5, 15, 7]))",
                "java": "System.out.println(findSum(new int[]{10, -5, 15, 7}));",
                "cpp": "cout << findSum({10, -5, 15, 7});",
                "c": "printf(\"%d\", findSum((int[]){10, -5, 15, 7}, 4));",
                "javascript": "console.log(findSum([10, -5, 15, 7]));"
            }
        }
    ],
    "examples": [
        {
            "input": "[1, 2, 3, 4, 5]",
            "output": "15",
            "explanation": "The sum of elements is 1 + 2 + 3 + 4 + 5 = 15."
        }
    ],
    "hints": [
        "You can use a loop to sum all elements.",
        "Consider using built-in sum() functions if available."
    ]
};

const seed = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI, {
            serverSelectionTimeoutMS: 5000
        });
        console.log('Connected to MongoDB');

        // 1. Create a dummy HR User
        let hrUser = await User.findOne({ email: 'hr@example.com' });
        if (!hrUser) {
            hrUser = await User.create({
                email: 'hr@example.com',
                passwordHash: '$2b$12$e/y.e/y.e/y.e/y.e/y.e/y.', // Dummy hash
                firstName: 'Demo',
                lastName: 'HR',
                role: 'hr'
            });
            console.log('Created HR User');
        }

        // 2. Create a Test
        let test = await Test.findOne({ title: 'Algorithm Basics' });
        if (!test) {
            test = await Test.create({
                title: 'Algorithm Basics',
                description: 'A basic test for algorithms',
                duration: 60,
                totalQuestions: 1,
                createdBy: hrUser._id,
                isPublished: true
            });
            console.log('Created Test');
        }

        // 3. Create the Question
        // Check if question exists by slug
        const existingQ = await Question.findOne({ slug: questionData.slug, testId: test._id });
        if (existingQ) {
            console.log('Question already exists, updating...');
            Object.assign(existingQ, questionData);
            await existingQ.save();
        } else {
            console.log('Creating new Question...');
            await Question.create({
                ...questionData,
                testId: test._id,
                type: 'code'
            });
        }

        console.log('Seed completed successfully!');
        process.exit(0);
    } catch (error) {
        console.error('Seed failed:', error);
        process.exit(1);
    }
};

seed();
