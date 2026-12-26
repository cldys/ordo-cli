// Published resources, indexed by destination (and profile for the AGENTS block).
// Each entry is [LF count, SHA-256 of UTF-8 with LF endings]. Keep older entries
// when registering new render() outputs. Never take this allowlist from the target.
// Ordo 4750281, ae2524c, 4f78e37, b35f2fb and the project OpenSpec skills in 5187f6b.
export const releases: Record<string, [number, string][]> = {
  'AGENTS.md:general': [
    [24, '95a1165387a4f6c02f3ca9f05e849e69cb21ddca0d39c5ed014a15ce4746e5f2'],
    [20, '62393ea35996c5ac5ed1e2530d4df28875ee36a6d06bfacf1053893f16e6a223'],
    [22, 'e8646b1530cf712bc794787ae4c6194d3986b25f48f616177d891c43184f62a5'],
    [22, 'dbf0efb7416696c666acf5c59752debb44714d9524603cc393698fad138e55f4'],
    [22, '1d8e2a7af1e9b8f7692b4cda2ca7d4881470718b1e90fbb590d48645a7bdddbe'],
    [13, 'a43a15d9198616e008082d1deae45668d4af8b878e66def19e744ec4a971ae33'],
    [13, '05da581f05dee34a2a7ef9f5bdad4b76f366ee4d880cb97767c6eec35e1e5f7a'],
    [13, '3a55370fa3b2945c235bf548a055136b52e49495eb8c84cd2cf3982f23509dc5'],
    [13, '0f8f8265c7d8cc23c834c9d176a31f9588c50e91fced3da12455445e1800d6ef'],
    [13, '91ee049e868565a5e047d2806e10bb7bcd1cab1d0e446ea5314a8f1207d90585'],
  ],
  'AGENTS.md:frontend': [
    [26, '0b9c0272f637b5590d426f46746748d29c28578fb21dba91de99569ef9487e64'],
    [22, '429cb361782416eecc74dc0e272d8361c80facebaf630001b380f1f7aa55953c'],
    [24, '3351a14cbf87621aaa75f3afa569bd280e626be32bae085ce57fbd110e9b1aaf'],
    [24, '4053c8cae9ab1c0755db4310b9e1a59d496fa124d8ea8e2b7e10584fd8d0347b'],
    [24, 'c3f03b5294fcfd044ef0ba71cc67d70909ff7a04bde9d7a5bfef86c892982d78'],
    [15, '2080c4f071f7e0023dc4a3e0841d0563766876b2dfbd5a3a73675ec4ccfc0fb6'],
    [15, '51372138a7244281cbb3586259cbeac246ccf22e0e8f7a383d45116a52c8bd6c'],
    [15, '633ebfc688951ad8086d6f6eea7434c21a19572042ec2e9c250db98e1ede80e5'],
    [15, '5831fa12645aee3fe4b6f91b9a8f22e0f1e25bd38fdd8075eeeeea08660b53ad'],
    [15, '7075e7850e3c38c6a71e6a20718ba4a569ab046a54d2ee635b38ed4d2a4052c2'],
  ],
  'AGENTS.md:backend': [
    [26, 'bcb2323bea82ad747e17346a402230bdb090f6054f9c697da4d9e91ca7d14cca'],
    [22, 'b9da7352de97ffd65edc5659646a97e7a6566d751bf96fcc96e53f6a2002a4aa'],
    [24, '8c3bc3da8e69bbda4031a553e372d0f1208cc461c9d8243c4b838f13e4a72f9e'],
    [24, '935d5d8cf0b6681f500e08e963b5e884aab4c1bc01867c906c0a13bdd5357f76'],
    [24, '8905ba9988c36a16e392c42e3a0187b5bdd40cd8824c68aa1e8226eef80e07c5'],
    [15, '503cd211b04c88291524fea9990fda29d095e2a020924f5cf1df0d7a6449888b'],
    [15, '69c6f1c40fa439f974078152886e8b3da60617ed08b45dcee32ac9a43091965e'],
    [15, 'b7e16b2311cd92c1d2723a8df5ee707a8a4cd2c9a82844d23b3a5879569f8896'],
    [15, 'a2084a52cfbf9d17195961b3427526eabc570fa4a13e57a30297957acc06d764'],
    [15, '2ddc6b33507dae2964d473c9eeb5f173e1251f66298dc651561c82d80b911adf'],
  ],
  'AGENTS.md:fullstack': [
    [30, '8f67590e5ec4868fe291aebfd089c4dc771f7a275de09f9f91764550597b5420'],
    [26, '43fda7cd4f80a6bb4b0f30dc1682ad3997db8e86200c73e321bf745dc2a1fa1b'],
    [28, 'bf0009d47351cf7ce5d325732eb1876dc052c7da70bcd063605686371fddf5f6'],
    [28, 'a419c33eb059878a52a0126bd2e88a227fedff56877738356cedbb2b708d6441'],
    [28, '06906c52eaa79fce7552893e1fb5218dc1f7c129746ddbf1327e3bb84d274a2b'],
    [19, '09c7b5565255b9d6498c40931543d22af97fa7478f85b2af23f65e65c1c650d3'],
    [19, '9668a46b0faaf08e7b91bd18b2a97270f78f8aa57789fa42bdf5bb10747afe1a'],
    [19, 'b897140578b3150e01fafbae2676cbdb1bb258017ad5cd7fa1f0c29bd232b50b'],
    [19, '5ab7391f44ff4eba29c3975050a563418229b29212b4ff0883431f215760d637'],
    [19, '2e52edc80de3b451cf1fa2978a675fecb5dd40681b41427b9638936a50dc4d6c'],
  ],
  '.ordo/rules/frontend.md': [
    [5, 'fb9a2107bfe8d8b09d8c183401b848aa64c75a60636265f8ef9e3d612cf03981'],
    [6, '83bd9ee32e9b5fa874bcd7250dc1cdda22df2058368eeea6d7a5e8b99f36a129'],
    [6, 'fdedcfa816b159c5a8820bdca0654a863693bcf8c05b43ca7ce8bb02dab3fbdb'],
  ],
  '.ordo/rules/backend.md': [
    [5, '2f5be76a36ccdeb5eabe0c0cbcd64e4a478ab3e9552a4e64419e5c3f9382d383'],
    [5, '65c543bd15818466d1fb9a7b730e0c4a55b3f205c615f1b2597fb8474043cd9b'],
    [6, '53095fa45e11c46027b0d5d5912f9f182e0062afef0af12ed84b22dfbe81cac8'],
  ],
  '.ordo/rules/fullstack.md': [
    [5, '423ac7a12a39c368f7c319f5b776eb36cd40cf8f6707a202841245491009943c'],
    [5, '4186329faf555652ed2936962946d9d07195dd739a1228d6c0bbf862cc44f8e4'],
    [6, '501f1e078679a3a56f28f774c69f226a29274ba2cfc5faadb9adc8e0c6e72402'],
  ],
  '.ordo/rules/common.md': [
    [20, 'b60f9831a6d2ad0b159da69e76f1f3615d09e3748adec5e5b0bbb046087a5aee'],
    [29, '149f53dd59fddbecdde2c8bcdb3a5a246853f5cae45113cbcd616452ed8d87b9'],
    [32, 'ceb9a1fea4a985cc76ec743297eb6a0f71b89fdafe3e5f09ca9ba8d88a926eb1'],
    [40, 'd4cb6d10ad3d2fdf3a0fa14175d2a87cc394fa7520fd0f30d74deb9a06d8561f'],
    [47, 'bf12ce2498f5c34c12d402b1a10b2dc192c4a5a18e9fe47e53b3f6de4053aa21'],
    [50, 'd334324930263b5bd603f3245fde1e8488c2214b2447d6aa9577ce4dbeb247b7'],
    [54, '9df5fe6b2b15356a4c15e1627a034655876bc77147fca0cb6c61779ab886d77f'],
    [63, 'bd8fe6cd6fe88afc0e746cbff8d976eaaf848e7230260c746613b74437161a49'],
    [29, '9b4638086743dc350860f052cf4b7bf0d55aeb46976b60e0d3a29b90c0196aa5'],
    [27, '92381ed204a13850db7f6b60df268ccdf47e3403e92226bfeea721b1ab119d50'],
    [31, '5354f31f0ca2452143a8abcd778e29dc9b9f8307d10ae84ce8f780097dda8d17'],
    [32, 'ebef50f44023a7f9e79ea1332ad032f906a90993b5013566c66faea8399b5183'],
    [33, 'c5449caa70492eddd265f1fd93437166e4be4e9d8314cbab44b98992004b240f'],
    [40, 'ab1261995504ebd5321e058981f21834a149e1035c508d9ad085c9e05ba1efa8'],
    [42, '57e6974635a1e22304da4e529358ae6eabba9f444b18a0f936049c38a7dac304'],
  ],
  '.ordo/rules/openspec.md': [
    [24, '8927ea5982b4f056f158d92cfab62372e9f1d25c35213c72ebd0ceebd7edcc44'],
    [22, '492e476bad4c3057038eddfafa1df46a1211b58eb838e608c017c27da5c0362d'],
    [25, 'd1622785918e41c0b8d24b3f52beba8081f2a9416c8e63c9dd484c830e75e486'],
    [26, 'b316eef7164a4ebbb5ef30719aa4b1b5f502f1e0c7e83017c49f8bc989e6f949'],
    [28, '291269dff0b44861a39452d00b87751fcec3909ba574910f29926da335a8bbd2'],
  ],
  '.ordo/rules/delivery.md': [
    [15, '94e80ee0a5f6e87871d8563430efe0de6b4e5463217ea23e5dc887cb75b5a9c1'],
    [21, '352b7c59de953feee6734e20d1809b68a688d757ee4f6ff2cf64aa038382b098'],
    [15, 'f2762257d69c07309e8f14f166fc286677d30ec565d5eb2b7eb65da8eee51868'],
    [28, '0ca99c8b6ea221151677c1cc2551bbbafa937afbad06788e7e145eb16a144b3d'],
  ],
  '.agents/skills/ordo-acceptance-report/SKILL.md': [
    [17, '2c19fedbbecdc7c00840b0c8f4d8e9552b40328ad89566192a9d9a0b45d6b66c'],
    [23, '1a23727bcbf69fa09a6c44dbbdde911f92f7f2687db7b2b91aafaa1dd58ff768'],
    [23, 'ff22989003b5c4dd475335c6308c28dafd6036f5da0dfde254b68852730a2eec'],
    [25, '2c204a5389623bcdc2ed0ae3b34d506b765a4fb74262eeb61c2168bfdadcf408'],
    [31, '954e0c4f526be333fc7e9b4c5431ac34f359b68ee6367092d40a4f92648e440a'],
    [31, 'd4aaa20ede3aef830426186006029f6c62d17808e7f0fc12331b992fc0eb6138'],
  ],
  '.agents/skills/ordo-rebuild/SKILL.md': [
    [58, '26925b15f16d04e2d3c2ffa5e4e15ff087955b72cc644ae49045159785feb201'],
  ],
  '.agents/skills/ordo-rebuild/agents/openai.yaml': [
    [2, 'a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94'],
  ],
  '.agents/skills/ordo/ordo-acceptance-report/SKILL.md': [
    [31, 'd4aaa20ede3aef830426186006029f6c62d17808e7f0fc12331b992fc0eb6138'],
  ],
  '.agents/skills/ordo/ordo-rebuild/SKILL.md': [
    [58, '26925b15f16d04e2d3c2ffa5e4e15ff087955b72cc644ae49045159785feb201'],
  ],
  '.agents/skills/ordo/ordo-rebuild/agents/openai.yaml': [
    [2, 'a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94'],
  ],
  '.agents/skills/openspec-apply-change/SKILL.md': [
    [219, 'db257a5123c9552bbc37da1c16bbfd388111d3e11c967d7b734aa05216e08e64'],
  ],
  '.agents/skills/openspec-archive-change/SKILL.md': [
    [245, 'f640747037f784e5efea61d85e6110339035480944513b50ff92301eb97e08c0'],
  ],
  '.agents/skills/openspec-explore/SKILL.md': [
    [368, 'a112b3b8739af80a36c27b678f0d0ebfaa9e55794729b663d7ba5b8c5a59d211'],
  ],
  '.agents/skills/openspec-propose/SKILL.md': [
    [187, 'b293df391b46cc3f8e2de010d87ba6798e6a63bef90436daf6d4469f7b7e9992'],
  ],
  '.agents/skills/openspec-sync-specs/SKILL.md': [
    [293, '282d66a928e6548bb70436e3dee129410a4b4a676a614934da84bda1a054a7e4'],
  ],
  '.agents/skills/openspec-update-change/SKILL.md': [
    [112, '1351cbf78f8662eeab888848a0f210ebddcb0bb3bbf7a94a978b4f93bff9fa6a'],
  ],
  '.agents/skills/openspec/SKILL.md': [
    [68, '3efb997a866ba916c340a5e2f24ed7b9d0576460e13658849c8cb05d51ca6885'],
  ],
  '.agents/skills/openspec/references/answers.md': [
    [43, '859b359660cfad7f8fe3a365ee382428f4ee11e64ad4f65aa3ea891f91962de2'],
  ],
  '.agents/skills/openspec/references/project-config.md': [
    [22, 'e34469441c3b325a5d62378502a15970ff702e09c013427032a152fa8a76e3e9'],
  ],
  '.agents/skills/openspec/references/where-things-stand.md': [
    [10, '7abd5d2b62a3818a7a8e920d2207e609150564b7fd9c26043e922463380f8371'],
  ],
}
