import { describe, expect, it } from 'vitest';
import { parseCookie, stackUrls, stripUrl, valueShape } from '../src/setby.js';

describe('parseCookie', () => {
  it.each([
    ['a=1', 'www.example.com', 'a', 'www.example.com'],
    ['a=b=c; Path=/; Domain=Example.com', 'www.example.com', 'a', '.example.com'],
    ['a=1; domain=.example.com', 'www.example.com', 'a', '.example.com'],
    ['a=1; domain=', 'example.com', 'a', 'example.com'],
    ['a=1; domain=127.0.0.1', '127.0.0.1', 'a', '127.0.0.1'],
    ['justvalue', 'example.com', '', 'example.com'],
  ])('%s on %s', (line, host, name, domain) => {
    expect(parseCookie(line, host)).toEqual({ name, domain, removes: false });
  });

  it('sees deletions, and lets Max-Age win over Expires', () => {
    const past = 'expires=Thu, 01 Jan 1970 00:00:00 GMT';
    expect(parseCookie('a=; max-age=0', 'x.dk').removes).toBe(true);
    expect(parseCookie(`a=; ${past}`, 'x.dk').removes).toBe(true);
    expect(parseCookie(`a=1; max-age=60; ${past}`, 'x.dk').removes).toBe(false);
  });
});

describe('stackUrls', () => {
  it('lists script URLs nearest first, without query, repeats or more than three', () => {
    const stack = `Error
    at note (<anonymous>:12:21)
    at set (https://a.dk:8443/one.js?id=1:2:3)
    at https://a.dk:8443/one.js?id=2:9:9
    at eval (eval at run (https://b.dk/two.js:1:1), <anonymous>:1:1)
    at blob:https://a.dk/1234:1:1
    at async https://c.dk/three.js:1:1
    at https://d.dk/four.js:1:1`;
    expect(stackUrls(stack)).toEqual(['https://a.dk:8443/one.js', 'https://b.dk/two.js', 'https://c.dk/three.js']);
  });
});

it('stripUrl drops query, fragment and credentials', () => {
  expect(stripUrl('https://user:pw@a.dk/p?q=1#h')).toBe('https://a.dk/p');
});

it.each([
  ['1734771600', 'digits'],
  ['3f2504e0-4f89-41d3-9a0c-0305e82c3301', 'uuid'],
  ['{"a":1}', 'json-like'],
  ['%7B%22a%22%3A1%7D', 'json-like'],
  ['GA1.1.1.1', 'other'],
  ['', 'other'],
])('valueShape of "%s" is %s', (value, kind) => {
  expect(valueShape(value)).toEqual({ length: value.length, kind });
});
