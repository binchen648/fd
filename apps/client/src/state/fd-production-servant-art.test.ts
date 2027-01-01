import { createProductionServantArtCatalogSessions } from '../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveCardImageUrl, resolveEntityImageUrl } from './fd-asset-registry';
import { projectSevenAuthoringSessionFixture } from './seven-authoring-smoke-fixture';

const library = JSON.parse(readFileSync(resolve(__dirname, '../../../../data/generated/fd-playtest-v1.content-library.json'), 'utf8'));
const packManifest = JSON.parse(readFileSync(resolve(__dirname, '../../../../data/packs/fd-playtest-v1/pack.json'), 'utf8'));

describe('production servant art identity', () => {
  it('retains the printed-name-reviewed bytes for easily reversed card identities', () => {
    // Oracle: original CHM faces reviewed by printed name, not archive array order.
    const reviewedFaces: Record<string, string> = {
      'servant.shakespeare.overview': '1c4450fca3635420e5ad2bea5d1b2bfe577baa88288cb6fdc58c4ee5a8cfc0ec',
      'servant.shakespeare.skill.sc-shakespeare-1': '31d5244a00c830eb7af81e3ad62b76b1b5ae993e2f46aae69c6636411127c1b1',
      'servant.shakespeare.skill.sc-shakespeare-2': '9799bc3ab39fe4c15f9e2d873cb79f638d5219fed51c6d5f3ae5f6b2d8afbff0',
      'servant.shakespeare.skill.sc-shakespeare-3': 'a0c6d3d968b922a4e75314b2664a659689aa0ded8caebe8ff8e54d31cb39666d',
      'servant.melusine': '565dd7ce9bc405d5301493ac5a7e6fcec1de4051eaca16dfa08c99fe9d8f8cc3',
      'servant.melusine.skill.sc-melusine-2': '57d3056382860c137ce8e602eb2b2135ce421567a234423118de867b5402244f',
      'servant.melusine.skill.sc-melusine-3': '4f1bb56c9ce998611229d79e68c7ea6cbbcd244f1b26c2a90dede091d1d484ec',
      'servant.melusine.skill.sc-melusine-1': 'e0d5a9c19aebbfe149c3a2602b3b93bc71239a81a8d8e9f8d98110a77c57feb6',
      'servant.albion': '77fc45ef344b1866eb3adeed8c6e0853d73917ba599336e53b0aef8b3ebb4121',
      'servant.albion.skill.sc-albion-1': '2861ef6cc68b542267621f4e54c1f4c03d3d7cc0278ff6c9dc1724d6576855a5',
      'servant.albion.skill.sc-albion-2': 'c5d6cf6702f194df26518558e2ea8baf0d1814de2f86ffcec6ea3bcef1a6a127',
      'servant.albion.skill.sc-albion-3': '9dec1b51aa0c114cb3538b2a2321ec6dff527cf760fc8af75136894665c22bd1',
      'servant.sasaki': 'e52cac86c4c27cd812c41c659083c4a19646fe752d1edb5fccfe3518cb250e3c',
      'servant.sasaki.skill.sc-sasaki-1': 'f379958903f620786164eff4e9b788cf513d1a6745b5c803c788b1bdbbf066c4',
      'servant.sasaki.skill.sc-sasaki-2': '5372e8d25d7d90eeb6fd2f6f5497125676f72881cec337436bfa93cd436de686',
      'servant.sasaki.skill.sc-sasaki-3': 'd781334c21e80cd815f999647ae4c4df34e9ad86b327020bba9680c4ecac6ea5',
      'servant.nitocris': '4a78aa0fd1260e323d847dea759048c9c2d7da98c72ddd33f1707236027fba0e',
      'servant.nitocris.skill.sc-nitocris-1': '6d521c2755a74624820be5a713942f33f229898288f4015ef06a71db2668635c',
      'servant.nitocris.skill.sc-nitocris-2': '364247bf4fbe85be3f0168d8c472297aef561dac973b295a36bf20347951ec64',
      'servant.nitocris.skill.sc-nitocris-3': '4b222b3f5df521f38c6ddd62a3d3fec56e4378935ace3e5ef3b166e638d77f67',
      'servant.morgan': 'e92ffa17709a27872dfddef58234db63d2531d563d9fb208a7f480cb85f332fa',
      'servant.morgan.skill.sc-morgan-1': '5ddc9ccc8b47cae33adeff92785424667fb6e1dac8719fd53194be2e3f7c1b4a',
      'servant.morgan.skill.sc-morgan-2': '93928a0e791fefebb9ceb600232792b87b641a87cb012fb10c818c5e35a4c0db',
      'servant.morgan.skill.sc-morgan-3': '8c7e494672765457330625bc3cf4c2afc3d493d71f724699f72f4ceaa9b2570f',
      'servant.hijikata': 'fb1d70ead5e8fae09fb825709a30d0dcf43c3a9b5b4cd5eb5aa131c352fb8469',
      'servant.hijikata.skill.sc-hijikata-1': '0b3726661059fd34a3424bd7e11636bcd041a7156c9cff0c8f5c5e5d3b83840f',
      'servant.hijikata.skill.sc-hijikata-2': 'f50850786abe58282b2ab5d585be68645cbc16427681e7571f48c68de812d92e',
      'servant.hijikata.skill.sc-hijikata-3': '0eccb4fd3d96201475c681cec64be89061061dce2cbcbf86fb97018c4f8ae9c8',
      'card.x-berserker': 'e3ab3d1a805692e5973259c32794a1ae2ce3150563437734e5a384cacfd0d814',
      'servant.valkyrie': 'b80fd662a673e20365ce09b540bdd8a4b2ec5e6e64288e8463253b86f3c6a7bb',
      'servant.valkyrie.skill.sc-valkyrie-1': 'ed9b207217ac73283a5b99c2e82983f93a913ece677ca7bda410a7713009453b',
      'servant.valkyrie.skill.sc-valkyrie-2': '62c9d41afa1a6908de4d79ad7273136b0df4be433c179f8037a1e9e20daa8603',
      'servant.valkyrie.skill.sc-valkyrie-3': '2cee961117d73594a23bb2cd000b56398de5ab969733645653c51c71a45bff80',
      'card.x-commanderortlinde': '921283338556c28b5844ae10ec77604eb93172c5944300919ed66b56e9315f59',
      'card.x-commanderhildr': '5bd1b828a84bef22830104014e756d370bc1279dc37c279abaec1e537e74ae41',
      'card.x-commanderthrud': 'd6e99b94b17fa179ab86070dbf0db4a66b71cb76b0e7c0b6e11e31c2b639a325',
      'servant.tezcat': '1f95e1eef4717bdc58a142ffdd3519b64611bf85c8055765f6e876af6146116a',
      'servant.tezcat.skill.sc-tezcat-1': 'e3b5492916dfcacc1cb2beba400439d7d61be728fbf23fe09d7091157542dc96',
      'servant.tezcat.skill.sc-tezcat-2': 'e3f350c956948b7abc2292836b811208f45940826667ed6c79946d4fb9041217',
      'servant.tezcat.skill.sc-tezcat-3': 'b6571400203d6b21c6ff173c1e537075a65d8343c8cb87a9d99d2ec625171082',
      'servant.skadi.skill.sc-skadi-2': 'f1c0ffe3bfbd034f5b6fa94fcb797e6149d4d7f64899786406460b3745a083d0',
      'servant.skadi.skill.sc-skadi-3': 'efb99069bd0ecb90cf6af291099f2a704b24e725aa296e3b5b897c542b8abf26',
      'servant.skadi': 'c0b24ff9fe61774b5c88c5d6f7beaa1bbed82fba1e38fc12adeabff6a8e8e1d1',
      'servant.skadi.skill.sc-skadi-1': 'bd96ab8fcb89b7a8d58ad375b3e5cc342a1e14128e394b366d301bc3f2d963de',
      'servant.carmilla': '551142d256335039c4319e77f8b5fc3a4984028c55ae0444a17300c5eafe9b91',
      'servant.carmilla.skill.sc-carmilla-1': '02680b099a3c42381478b348a7e7dc26a5f31a0163a6501e3747a9c76b21cfe7',
      'servant.carmilla.skill.sc-carmilla-2': 'af210e5a18ae5e36196adba4db2dd01af0af36f8005333e863beba506209f57c',
      'servant.carmilla.skill.sc-carmilla-3': 'ff36ac2cb000cfd12469c040a53a08d1c69f33dd9d40084a2c6e59c5e457ce53',
      'servant.artoriac.skill.sc-artoriac-4': '3207e54465f295be402546770d964110e0069a69889425044c7d50937350056b',
      'servant.artoriac.skill.sc-artoriac-5': 'bc4aaf60eb48ff872a6eb1ff02d89adda54c57980b073b6200c050379c71dd4c',
      'servant.euryale.skill.sc-euryale-2': 'f88ab3b687673050433398fa8d3b57e762b761d350139b10dc85ad3907ad5500',
      'servant.billy.skill.sc-billy-2': 'c0be3865e4ce18ecf2d169b0c09eb831fc8bbfea1cf60487d36cee69658e6d52',
      'servant.hassan.skill.sc-hassan-1': 'a3d64f0d01da5ee20bf6946ace623282a018ae4e5a9a2d206f3392158a43a82b',
      'servant.hokusai.skill.sc-hokusai-1': '0d3c9b5379d4cb26353d58f7f4f25ebe82ac10ce4a07af3b31faf8c6b6049542',
      'servant.sigurd.skill.sc-sigurd-1': 'fd48dbcb722d76fe49895981318c03a8c79dc41960fc8ab8f0415356b9ac5e73',
      'servant.sigurd.skill.sc-sigurd-2': '03d736f16a4396b43211c2113806f6dd6c72e678483356f77112b1852bd0d9ae',
      'servant.xiangyu.skill.sc-xiangyu-1': '3b5ace5d0ed53d22f05f390af32f01db0f91476f4f26f5d94cbb36e173d30251',
      'servant.altera.overview': 'fc9baa551af05fdd45f92e84938dc81a491c169c2d12ecb5900b8fe21de61b42',
      'servant.altera.skill.sc-altera-3': '230c8144285717e01a3ad67977022cd463136456d0887885f14d3fa5b104516b',
      'servant.altera.skill.sc-altera-1': 'c6e46e59de46116fed5746043549ad27ca10823098448754532b85bb6342adc6',
      'servant.altera.skill.sc-altera-2': '2287342be48378a39b726e623bd685ccd4eb0dc7f58733b80d139c1bea50bba2',
      'event.civilization-ruins.harbor': '2402dccbd23183c6728e6b03b9ecd247cbc7dea7612080fa7f7adc60d36c246f',
      'event.civilization-ruins.city': '2aaa4abb3ccd271b1dd50676b05f6e47eff650675bae5df003180adda7183c3d',
      'event.civilization-ruins.temple': '10e64d723b572857972bf9e3ad707a3502a4e053b5a20c0401f30dd828efcaef',
      'servant.saitou.overview': 'f0dd82a9f0919cd89ffed0f4f02edc49ba78285c96db914449e7f413840b951f',
      'servant.saitou.skill.sc-saitou-1': '230c8144285717e01a3ad67977022cd463136456d0887885f14d3fa5b104516b',
      'servant.saitou.skill.sc-saitou-2': 'c3d72f2c7e385d1bc8e80ff21004b1517ad1cb0a43c6d3f7507434cd7e8c3bb7',
      'servant.saitou.skill.sc-saitou-3': '9d33f6419885416ffadc242b98616e78c2872abcc7fef6bef816b4aed3e8141a',
    };
    for (const [definitionId, digest] of Object.entries(reviewedFaces)) {
      const url = resolveCardImageUrl({ definitionId, ...(definitionId.endsWith('.overview') ? { cardType: 'servant_overview' } : {}) });
      const bytes = readFileSync(resolve(__dirname, '../../public', '.' + url));
      expect(createHash('sha256').update(bytes).digest('hex'), definitionId).toBe(digest);
    }
  });
  it('keeps Batch 4 mapped artwork byte-identical to the verified sources', () => {
    const receipt = JSON.parse(readFileSync(resolve(__dirname, '../../../../batch4-evidence/production-art-receipt.json'), 'utf8')) as Record<string,string>;
    expect(Object.keys(receipt)).toHaveLength(63);
    for (const [definitionId, hash] of Object.entries(receipt)) {
      const url = definitionId.split('.').length > 2 ? resolveCardImageUrl({ definitionId }) : resolveEntityImageUrl('servant',definitionId);
      expect(url,definitionId).toBe(`/assets/fd/real/production-servants/${definitionId}.png`);
      expect(createHash('sha256').update(readFileSync(resolve(__dirname,'../../public','.'+url))).digest('hex'),definitionId).toBe(hash);
    }
  });

  it('matches every Batch 5 portrait, skill and dedicated deck face to its reviewed SHA', () => {
    const receipt = JSON.parse(readFileSync(resolve(__dirname, '../../../../batch5-evidence/production-art-receipt.json'), 'utf8')) as Record<string, string>;
    expect(Object.keys(receipt)).toHaveLength(86);
    for (const [definitionId, digest] of Object.entries(receipt)) {
      const url = resolveCardImageUrl({ definitionId });
      expect(url, definitionId).toMatch(/^\/assets\/fd\/real\/production-servants\//);
      expect(createHash('sha256').update(readFileSync(resolve(__dirname, '../../public', '.' + url))).digest('hex'), definitionId).toBe(digest);
    }
  });

  it('binds the Mozart overview and each skill to its reviewed original image', () => {
    const hashes: Record<string,string> = {
      'servant.mozart': 'dacc4639fbb6db4df4bf030b3363059651c4017596584a613f8bbf6c5fb03dc9',
      'servant.mozart.skill.sc-mozart-1': '7c78819611480fc7f973c6b621d8796577e3f023db67628f757d116903e196de',
      'servant.mozart.skill.sc-mozart-2': '537e90cfcf63fa1de09e412f7d6ec5964ee3f7db0616a11fc89bd80b3006f96d',
      'servant.mozart.skill.sc-mozart-3': '31d5244a00c830eb7af81e3ad62b76b1b5ae993e2f46aae69c6636411127c1b1',
    };
    for (const [definitionId, digest] of Object.entries(hashes)) {
      const url = definitionId === 'servant.mozart' ? resolveEntityImageUrl('servant', definitionId) : resolveCardImageUrl({ definitionId });
      expect(url, definitionId).toBe(`/assets/fd/real/production-servants/${definitionId}.png`);
      expect(createHash('sha256').update(readFileSync(resolve(__dirname, '../../public', '.' + url))).digest('hex'), definitionId).toBe(digest);
    }
  });

  it('binds the Tametomo overview and each skill to its reviewed original image', () => {
    const hashes: Record<string, string> = {
      'servant.tametomo': '74904f23928691ca8519a02ec497af82091ad5dee26448c5d5dd0ec9adc42547',
      'servant.tametomo.skill.sc-tametomo-1': 'd7227a8d4773e5f2c3ee658ae582e1a6d52d6a091276ca6d28c80bf29fd8b275',
      'servant.tametomo.skill.sc-tametomo-2': '4ef5b05dfe1c2d2da6a61205a15ecc233105c1671cfb413ac23db00d12fcf60d',
      'servant.tametomo.skill.sc-tametomo-3': 'f798482144ab1a049699148cc17853f8bb40cafc4e972f58682c958dbbb6e082',
    };
    for (const [definitionId, digest] of Object.entries(hashes)) {
      const url = definitionId === 'servant.tametomo' ? resolveEntityImageUrl('servant', definitionId) : resolveCardImageUrl({ definitionId });
      expect(url, definitionId).toBe(`/assets/fd/real/production-servants/${definitionId}.png`);
      expect(createHash('sha256').update(readFileSync(resolve(__dirname, '../../public', '.' + url))).digest('hex'), definitionId).toBe(digest);
    }
  });

  it('binds the Emiya overview and each skill to its reviewed original image', () => {
    const hashes: Record<string, string> = {
      'servant.emiya': '706b04abe708428e413078cc76ec968222d50f09f46a8f8947b24f4fd013074e',
      'servant.emiya.skill.sc-emiya-1': '325fce344e4e922be58233745d3a1d29152a39a8baaff82cba78150707262dd3',
      'servant.emiya.skill.sc-emiya-2': 'fe4314198dc1f941fce305825fcc4948c10e42b078b9c372cc96af764e795d58',
      'servant.emiya.skill.sc-emiya-3': 'd7de6155a2df92f86fb05ae9ba674a0a6bd90c133cbe2f58a99687e16c47f47f',
    };
    for (const [definitionId, digest] of Object.entries(hashes)) {
      const url = definitionId === 'servant.emiya' ? resolveEntityImageUrl('servant', definitionId) : resolveCardImageUrl({ definitionId });
      expect(url, definitionId).toBe(`/assets/fd/real/production-servants/${definitionId}.png`);
      expect(createHash('sha256').update(readFileSync(resolve(__dirname, '../../public', '.' + url))).digest('hex'), definitionId).toBe(digest);
    }
  });

  it('binds the Arjuna overview and each skill to its reviewed original image', () => {
    const hashes: Record<string, string> = {
      'servant.arjuna': 'a97310c7bc38289b1a698e926965a8c6dd254388defd50d79717ed24cea993b4',
      'servant.arjuna.skill.sc-arjuna-1': 'fc71e0d8a597fc525077efdc107e20323d9d9976ce6b860989919ef87e1bbe04',
      'servant.arjuna.skill.sc-arjuna-2': '3fc6fda460051e61c80277a21b13fe76cb5131e2a12b3a11f95c124407508399',
      'servant.arjuna.skill.sc-arjuna-3': '7449762d66c2c877ef3715cce2f09e801bab9acff01f7aea7b5f9844ca0fa166',
    };
    for (const [definitionId, digest] of Object.entries(hashes)) {
      const url = definitionId === 'servant.arjuna' ? resolveEntityImageUrl('servant', definitionId) : resolveCardImageUrl({ definitionId });
      expect(url, definitionId).toBe(`/assets/fd/real/production-servants/${definitionId}.png`);
      expect(createHash('sha256').update(readFileSync(resolve(__dirname, '../../public', '.' + url))).digest('hex'), definitionId).toBe(digest);
    }
  });

  it('binds the Ashwatthama overview and each skill to its reviewed original image', () => {
    const hashes: Record<string, string> = {
      'servant.ashwatthama': '36234cbfdf3f238d01740d9e6f3a2a0d6d8a2c7d89a70e9bd2862d80e958ee94',
      'servant.ashwatthama.skill.sc-ashwatthama-1': 'cdac727f26fef4ee0ba3559aac8a6b4c6826322a0e687f0c12d1e13ae6ce278a',
      'servant.ashwatthama.skill.sc-ashwatthama-2': '6413e0a9da2630a34a75821ea6e0110613cfa42f0eea6abf67cc415bd85a1426',
      'servant.ashwatthama.skill.sc-ashwatthama-3': 'b01b93a3504abac4be4d1ee55b369778b588eb73f21616b11a7f65749c4bfcc2',
    };
    for (const [definitionId, digest] of Object.entries(hashes)) {
      const url = definitionId === 'servant.ashwatthama' ? resolveEntityImageUrl('servant', definitionId) : resolveCardImageUrl({ definitionId });
      expect(url, definitionId).toBe(`/assets/fd/real/production-servants/${definitionId}.png`);
      expect(createHash('sha256').update(readFileSync(resolve(__dirname, '../../public', '.' + url))).digest('hex'), definitionId).toBe(digest);
    }
  });

  it('binds the Chloe overview and each skill to its reviewed original image', () => {
    const hashes: Record<string, string> = {
      'servant.chloe': 'cabfe9b4a7327b0cd75eaab6e0175392e335861ce97dac5fe4b05ba37696f1f8',
      'servant.chloe.skill.sc-chloe-1': '8db397cb69976c30bb1ee26f1b452c6ef05eacc3f28256413284dc12d26e2889',
      'servant.chloe.skill.sc-chloe-2': '1f0268c7ecaa94f1b282206c0b4a250c0540738c8b8268ae7a1bb851bba3665d',
      'servant.chloe.skill.sc-chloe-3': '78d13b03ba723c8b3be0d22b953a695df6010e131739be5c11343931f1b73636',
    };
    for (const [definitionId, digest] of Object.entries(hashes)) {
      const url = definitionId === 'servant.chloe' ? resolveEntityImageUrl('servant', definitionId) : resolveCardImageUrl({ definitionId });
      expect(url, definitionId).toBe(`/assets/fd/real/production-servants/${definitionId}.png`);
      expect(createHash('sha256').update(readFileSync(resolve(__dirname, '../../public', '.' + url))).digest('hex'), definitionId).toBe(digest);
    }
  });

  it('binds the Arash overview and each skill to its reviewed original image', () => {
    const hashes: Record<string, string> = {
      'servant.arash': 'ef1defb4c481cdf827260540e07ccdb5f8692d0c6e8a9969a76534ab0a4346fe',
      'servant.arash.skill.sc-arash-1': 'ff502b736b5f7cf3c35572285a4a4159875529848212bead183fdbeb7a2f5818',
      'servant.arash.skill.sc-arash-2': '8413f24bc671ecefa7f7cb5df26f8b7639fc414740b545b6390b086eec754a93',
      'servant.arash.skill.sc-arash-3': '6251e8f72afe7f9f91823bc7c9e5a98d2d1ce2ac0a849c4cde21cf0981c9b918',
    };
    for (const [definitionId, digest] of Object.entries(hashes)) {
      const url = definitionId === 'servant.arash' ? resolveEntityImageUrl('servant', definitionId) : resolveCardImageUrl({ definitionId });
      expect(url, definitionId).toBe(`/assets/fd/real/production-servants/${definitionId}.png`);
      expect(createHash('sha256').update(readFileSync(resolve(__dirname, '../../public', '.' + url))).digest('hex'), definitionId).toBe(digest);
    }
  });

  it('binds the Sei Shonagon overview and each skill to its reviewed original image', () => {
    const hashes: Record<string, string> = {
      'servant.sei-shonagon': 'a54eda71e1e63d8335fef03911226d94e4a79d8d4d0da29603546d97f6221ac1',
      'servant.sei-shonagon.skill.sc-sei-shonagon-1': '4cad50b781138e6c53029da8fb6096d2fc24d40cdf934fcbcd4b1d9c70abb80a',
      'servant.sei-shonagon.skill.sc-sei-shonagon-2': '39ceadab94611d3bc99c3ee89f182b487cebb135344d2fd3a41778cc3162a666',
      'servant.sei-shonagon.skill.sc-sei-shonagon-3': '340dcc0c6fbf91315665a82c22fa60a4587df6a3cd0491c302f680592d32e9aa',
    };
    for (const [definitionId, digest] of Object.entries(hashes)) {
      const url = definitionId === 'servant.sei-shonagon' ? resolveEntityImageUrl('servant', definitionId) : resolveCardImageUrl({ definitionId });
      expect(url, definitionId).toBe(`/assets/fd/real/production-servants/${definitionId}.png`);
      expect(createHash('sha256').update(readFileSync(resolve(__dirname, '../../public', '.' + url))).digest('hex'), definitionId).toBe(digest);
    }
  });

  it('binds the Moriarty overview and each skill to its reviewed original image', () => {
    const hashes: Record<string, string> = {
      'servant.moriarty': '4e061ce6a050aa75ebc61e5e0103a91bef1f41b53f30d3f2a5105ce1b0b5f5e9',
      'servant.moriarty.skill.sc-moriarty-1': '1b90ec732beaa6058773d28323a8451337f68208ca974feda56e4ac62d1d0e61',
      'servant.moriarty.skill.sc-moriarty-2': '17d2ca68fb1c6a519e3ca8211805da8f10f34f42630a7e2d69922188df04f2ad',
      'servant.moriarty.skill.sc-moriarty-3': '328c061b9c104ffbf31123d123e57f4f164d4e8d92a77298c70a845785cf32e7',
    };
    for (const [definitionId, digest] of Object.entries(hashes)) {
      const url = definitionId === 'servant.moriarty' ? resolveEntityImageUrl('servant', definitionId) : resolveCardImageUrl({ definitionId });
      expect(url, definitionId).toBe(`/assets/fd/real/production-servants/${definitionId}.png`);
      expect(createHash('sha256').update(readFileSync(resolve(__dirname, '../../public', '.' + url))).digest('hex'), definitionId).toBe(digest);
    }
  });

  it('binds every production servant and card to dedicated PNG art', () => {
    const approvedServantIds = [...packManifest.servantFiles, ...(packManifest.authoringServantFiles ?? [])]
      .map((file: string) => JSON.parse(readFileSync(resolve(__dirname, '../../../..', file), 'utf8')).id as string);
    expect(new Set(library.servants.map((servant: { id: string }) => servant.id)).size).toBe(library.servants.length);
    expect(library.servants.map((servant: { id: string }) => servant.id).sort()).toEqual([...approvedServantIds].sort());
    expect(library.servants.length).toBeGreaterThanOrEqual(108);
    for (const servant of library.servants) {
      const portrait = resolveEntityImageUrl('servant', servant.id);
      expect(portrait, servant.id).toBe(`/assets/fd/real/production-servants/${servant.id}.png`);
      expect(existsSync(resolve(__dirname, '../../public', '.' + portrait))).toBe(true);
      expect(resolveCardImageUrl({ definitionId: servant.id + '.overview', cardType: 'servant_overview' })).toBe(portrait);
      for (const cardId of servant.skillCardIds) {
        const url = resolveCardImageUrl({ definitionId: cardId });
        expect(url, cardId).toBe(`/assets/fd/real/production-servants/${cardId}.png`);
        expect(existsSync(resolve(__dirname, '../../public', '.' + url)), cardId).toBe(true);
      }
    }
  });

  it('provides dedicated art for every card in all compiled decks, including the replacement deck', () => {
    const ids = new Set<string>(library.servants.flatMap((s: { id: string }) => library.rules.decks[s.id]));
    for (const definitionId of ids) {
      const url = resolveCardImageUrl({ definitionId });
      expect(url, definitionId).not.toContain('/placeholders/');
      expect(url, definitionId).toMatch(/\.png$/);
      expect(existsSync(resolve(__dirname, '../../public', '.' + url)), definitionId).toBe(true);
    }
  });

  it('carries exact mapped images through actual Session projections for all selectable servants', () => {
    const ids: string[] = library.servants.map((s: { id: string }) => s.id)
      .filter((id: string) => library.rules.characters[id].publicInformation?.initialRoster !== 'replacement_only');
    const covered = new Set<string>();
    for (const session of createProductionServantArtCatalogSessions()) {
      session.runUntilHumanInputOrRoundEnd();
      for (const pairing of session.pairings) {
        covered.add(pairing.servant.id);
        const fixture = projectSevenAuthoringSessionFixture(session, pairing.playerId);
        for (const card of fixture.cards.filter(c => c.definitionId?.startsWith(pairing.servant.id + '.skill.'))) {
          expect(card.imageUrl, card.definitionId).toBe(resolveCardImageUrl({ definitionId: card.definitionId! }));
          expect(card.imageUrl).toMatch(/\.png$/);
        }
        expect(fixture.self.hand.length).toBeGreaterThan(0);
        for (const instanceId of fixture.self.hand) {
          const card = fixture.cards.find(c => c.instanceId === instanceId)!;
          expect(card.imageUrl, card.definitionId).toBe(resolveCardImageUrl({ definitionId: card.definitionId! }));
          expect(card.imageUrl).toMatch(/\.png$/);
        }
      }
    }
    expect([...covered].sort()).toEqual([...ids].sort());
  }, 15_000); // Covers every seven-seat session group in the published roster.
});
