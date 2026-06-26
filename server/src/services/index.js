'use strict';

module.exports = {
  ...require('./investigationService'),
  ...require('./heuristicInvestigator')
};