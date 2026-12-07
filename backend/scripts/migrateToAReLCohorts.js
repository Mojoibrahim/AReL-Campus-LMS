require('dotenv').config();
const mongoose = require('mongoose');
const School = require('../models/School');
const Classroom = require('../models/Classroom');
const User = require('../models/User');
const Course = require('../models/Course');

async function migrate() {
    if (!process.env.MONGO_URI) throw new Error('MONGO_URI must be configured');

    await mongoose.connect(process.env.MONGO_URI);

    const schools = await School.find();
    let target = schools.find(school => school.name === 'AReL Campus');
    const legacy = schools.find(school => school.name === 'Kadugli Primary & Junior Secondary School');

    if (!target) {
        target = legacy
            ? await School.findByIdAndUpdate(
                legacy._id,
                {
                    $set: {
                        name: 'AReL Campus',
                        code: 'AREL_CAMPUS',
                        activeAcademicYear: legacy.activeAcademicYear || '',
                    },
                },
                { new: true, runValidators: true },
            )
            : await School.create({
                name: 'AReL Campus',
                code: 'AREL_CAMPUS',
                academicYears: [],
                activeAcademicYear: '',
                competencyLevels: [],
            });
    }

    const academicYears = [...new Set(schools.flatMap(school => school.academicYears || []).filter(Boolean))];
    if (target.activeAcademicYear && !academicYears.includes(target.activeAcademicYear)) {
        academicYears.push(target.activeAcademicYear);
    }
    await School.findByIdAndUpdate(target._id, {
        $set: {
            name: 'AReL Campus',
            code: target.code || 'AREL_CAMPUS',
            academicYears,
        },
    });

    await Classroom.updateMany({}, { $set: { school: target._id }, $unset: { stream: '' } });
    await User.updateMany({}, { $set: { school: target._id } });
    await Course.updateMany({}, { $set: { school: target._id } });

    const classrooms = await Classroom.find().sort({ createdAt: 1 });
    const keepByCohort = new Map();

    for (const classroom of classrooms) {
        const key = `${classroom.academicYear}|${classroom.grade}`;
        const kept = keepByCohort.get(key);
        if (!kept) {
            keepByCohort.set(key, classroom);
            continue;
        }

        kept.learningAreas = [...new Set([...(kept.learningAreas || []), ...(classroom.learningAreas || [])])].slice(0, 30);
        kept.teachers = [...new Set([...(kept.teachers || []), ...(classroom.teachers || [])].map(String))];
        kept.learners = [...new Set([...(kept.learners || []), ...(classroom.learners || [])].map(String))];

        await Classroom.findByIdAndUpdate(classroom._id, { $unset: { stream: '' } });
        await User.updateMany(
            { $or: [{ classroom: classroom._id }, { grade: classroom.grade }] },
            { $set: { school: target._id, academicYear: kept.academicYear, grade: kept.grade, classroom: kept._id, className: `Cohort ${kept.grade}` } },
        );
        await Course.updateMany(
            { classrooms: classroom._id },
            { $set: { 'classrooms.$[old]': kept._id } },
            { arrayFilters: [{ old: classroom._id }] },
        );
        await Classroom.findByIdAndDelete(classroom._id);
    }

    for (const classroom of keepByCohort.values()) {
        await Classroom.findByIdAndUpdate(classroom._id, {
            $set: {
                school: target._id,
                learningAreas: classroom.learningAreas,
                teachers: classroom.teachers,
                learners: classroom.learners,
            },
        });
    }

    const placedUsers = await User.find({ classroom: { $exists: true, $ne: null } });
    for (const user of placedUsers) {
        await User.findByIdAndUpdate(user._id, {
            $set: {
                school: target._id,
                className: user.grade == null ? '' : `Cohort ${user.grade}`,
            },
        });
    }

    await School.deleteMany({ _id: { $ne: target._id } });
    await Classroom.syncIndexes();
}

migrate()
    .then(async () => {
        await mongoose.disconnect();
        console.log('Migrated school and cohort data to AReL Campus.');
    })
    .catch(async error => {
        console.error('Cohort migration failed:', error.message);
        await mongoose.disconnect();
        process.exitCode = 1;
    });
