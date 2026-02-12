import { Question } from '../models/index.js';

const questionController = {
    getAllQuestions: async (req, res, next) => {
        try {
            // Logic to fetch questions, maybe paginate
            const questions = await Question.find();
            res.json(questions);
        } catch (error) {
            next(error);
        }
    },

    createQuestion: async (req, res, next) => {
        try {
            const question = new Question(req.body);
            const savedQuestion = await question.save();
            res.status(201).json(savedQuestion);
        } catch (error) {
            next(error);
        }
    },

    getAllTitles: async (req, res, next) => {
        try {
            const { difficulty, tags } = req.query;
            const query = {};
            if (difficulty && difficulty !== 'All') {
                query.difficulty = difficulty;
            }
            if (tags && tags !== 'All') {
                query.$or = [
                    { tags: tags },
                    { 'tags.topicName': tags }
                ];
            }

            const titles = await Question.find(query, {
                title: 1,
                description: 1,
                type: 1,
                difficulty: 1,
                points: 1,
                timeLimit: 1,
                tags: 1
            }).sort({ title: 1 });
            res.json(titles);
        } catch (error) {
            next(error);
        }
    },

    getAllTags: async (req, res, next) => {
        try {
            const rawTags = await Question.distinct('tags');
            const uniqueTopicNames = new Set();

            rawTags.forEach(tag => {
                if (typeof tag === 'string') {
                    uniqueTopicNames.add(tag);
                } else if (tag && tag.topicName) {
                    uniqueTopicNames.add(tag.topicName);
                }
            });

            res.json(Array.from(uniqueTopicNames).sort());
        } catch (error) {
            next(error);
        }
    },



};

export default questionController;
