const mongoose = require('mongoose');

const homepageSelectionSchema = new mongoose.Schema({
  _id: String,
  projects: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Project' }]
});

module.exports = mongoose.model('HomepageSelection', homepageSelectionSchema);
