import { normalizeName } from './normalize';

describe('normalizeName', () => {
  it.each([
    ['Pic épeiche', 'pic epeiche'],
    ['Œdicnème criard', 'oedicneme criard'],
    ['Bruant des neiges', 'bruant des neiges'],
    ['  Rouge-gorge   familier ', 'rouge gorge familier'],
    ["Pouillot de Bonelli's", 'pouillot de bonelli s'],
    ['Dryocopus martius', 'dryocopus martius'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeName(input)).toBe(expected);
  });
});
