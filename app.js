const express = require('express');
const app = express();
const userModel = require('./models/user');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const postModel = require('./models/post');
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const multerConfig = require('./config/multerconfig');

app.set('view engine', 'ejs');
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser())
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
    res.render('index');
})

app.get('/login', (req, res) => {
    res.render('login');
})

app.post('/login', async (req, res) => {
    const { email, password } = req.body;
    let userExists = await userModel.findOne({ email });
    if (!userExists) {
        return res.status(400).send('Something went wrong');
    }
    bcrypt.compare(password, userExists.password, (err, isMatch) => {
        if (err) throw err;
        if (isMatch) {
            let token = jwt.sign({ email: userExists.email, userid: userExists._id }, 'your_secret_key');
            res.cookie('token', token)
            res.redirect('/profile');
        } else {
            return res.status(400).send('Invalid credentials');
        }
    })
})

app.get('/logout', (req, res) => {
    res.clearCookie('token');
    res.redirect('/login');
})

app.post('/register', async (req, res) => {
    const { username, password, name, email, age } = req.body;
    let userExists = await userModel.findOne({ email });
    if (userExists) {
        return res.status(400).send('User already exists');
    }
    bcrypt.genSalt(10, async (err, salt) => {
        if (err) throw err;
        bcrypt.hash(password, salt, async (err, hash) => {
            if (err) throw err;
            const newUser = await userModel.create({
                username,
                password: hash,
                name,
                email,
                age
            });
            let token = jwt.sign({ email: newUser.email, userid: newUser._id }, 'your_secret_key');
            res.cookie('token', token)
            res.redirect('/profile');
        })
    })
})

app.get('/profile', isLoggedIn, async (req, res) => {
    let user = await userModel.findById(req.user.userid)
    await user.populate('posts');
    res.render('profile', { user });
})

app.get('/like/:id', isLoggedIn, async (req, res) => {
    const post = await postModel.findById(req.params.id);

    // 🛡️ Check if post exists
    if (!post) {
        return res.status(404).send('Post not found');
    }

    // 🛡️ Initialize likes array if not present (just in case)
    if (!Array.isArray(post.likes)) {
        post.likes = [];
    }

    // ✅ Toggle like
    const index = post.likes.findIndex((id) => id.equals(req.user.userid));

    if (index === -1) {
        post.likes.push(req.user.userid); // Add like
    } else {
        post.likes.splice(index, 1); // Remove like
    }

    await post.save();
    res.redirect('/profile');
});

app.get('/edit/:id', async (req, res) => {
    let post = await postModel.findById(req.params.id).populate('user');
    res.render('edit', { post });
})

app.post('/update/:id', async (req, res) => {
    let post = await postModel.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.redirect('/profile');
})

app.post('/post', isLoggedIn, async (req, res) => {
    let user = await userModel.findById(req.user.userid)
    let { content } = req.body;

    let post = await postModel.create({
        user: user._id,
        content
    })
    user.posts.push(post._id);
    await user.save();
    res.redirect('/profile');
})

function isLoggedIn(req, res, next) {
    let token = req.cookies.token;
    if (!token) {
        return res.redirect('/login');
    }
    jwt.verify(token, 'your_secret_key', (err, decoded) => {
        if (err) return res.redirect('/login');
        req.user = decoded;
        next();
    })
}

app.get('/profile/upload', (req, res) => {
    res.render('profilepic');
})

app.post('/upload', isLoggedIn, multerConfig.single('image'), async (req, res) => {
    let user = await userModel.findOne({ email: req.user.email });
    user.profilepic = req.file.filename;
    await user.save();
    console.log(req.file);
    res.redirect('/profile');
})

app.listen(3000)