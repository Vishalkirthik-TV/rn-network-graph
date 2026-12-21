const React = require('react');

function makeHostComponent(name) {
  return function MockSvgComponent(props) {
    return React.createElement(name, props);
  };
}

const Svg = makeHostComponent('Svg');

module.exports = {
  __esModule: true,
  default: Svg,
  Line: makeHostComponent('Line'),
  Path: makeHostComponent('Path'),
  Rect: makeHostComponent('Rect'),
  Text: makeHostComponent('SvgText'),
};
