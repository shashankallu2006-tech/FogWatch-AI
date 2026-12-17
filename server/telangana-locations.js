// District headquarters provide a practical statewide forecast overview.
// These are forecast grid points, not weather stations or district averages.
export const telanganaLocations = [
  ['Adilabad', 19.6641, 78.5320], ['Bhadradri Kothagudem', 17.5543, 80.6198],
  ['Hanumakonda', 18.0000, 79.5800], ['Hyderabad', 17.3850, 78.4867],
  ['Jagtial', 18.7947, 78.9166], ['Jangaon', 17.7260, 79.1520],
  ['Jayashankar Bhupalpally', 18.4362, 79.8635], ['Jogulamba Gadwal', 16.2340, 77.7950],
  ['Kamareddy', 18.3200, 78.3400], ['Karimnagar', 18.4386, 79.1288],
  ['Khammam', 17.2473, 80.1514], ['Kumuram Bheem Asifabad', 19.3619, 79.2794],
  ['Mahabubabad', 17.5970, 80.0030], ['Mahabubnagar', 16.7370, 77.9850],
  ['Mancherial', 18.8700, 79.4300], ['Medak', 18.0450, 78.2600],
  ['Medchal-Malkajgiri', 17.6300, 78.4800], ['Mulugu', 18.1900, 79.9400],
  ['Nagarkurnool', 16.4800, 78.3200], ['Nalgonda', 17.0575, 79.2690],
  ['Narayanpet', 16.7470, 77.4970], ['Nirmal', 19.0960, 78.3440],
  ['Nizamabad', 18.6725, 78.0941], ['Peddapalli', 18.6136, 79.3742],
  ['Rajanna Sircilla', 18.3880, 78.8100], ['Rangareddy', 17.2000, 78.2000],
  ['Sangareddy', 17.6248, 78.0867], ['Siddipet', 18.1018, 78.8520],
  ['Suryapet', 17.1400, 79.6200], ['Vikarabad', 17.3380, 77.9040],
  ['Wanaparthy', 16.3623, 78.0622], ['Warangal', 17.9689, 79.5941],
  ['Yadadri Bhuvanagiri', 17.5150, 78.8860],
].map(([district, latitude, longitude]) => ({ district, latitude, longitude }))
