const React = require('react');

function makeHostComponent(name) {
  return function MockHostComponent(props) {
    return React.createElement(name, props);
  };
}

function flattenStyle(style) {
  if (Array.isArray(style)) {
    const result = {};
    for (const entry of style.flat(Infinity)) {
      if (entry) {
        Object.assign(result, flattenStyle(entry));
      }
    }
    return result;
  }
  if (style && typeof style === 'object') {
    return style;
  }
  return {};
}

const StyleSheet = {
  create(styles) {
    return styles;
  },
  flatten: flattenStyle,
  absoluteFill: Object.freeze({
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  }),
  absoluteFillObject: Object.freeze({
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  }),
  hairlineWidth: 1,
};

module.exports = {
  View: makeHostComponent('View'),
  Text: makeHostComponent('Text'),
  StyleSheet,
};
